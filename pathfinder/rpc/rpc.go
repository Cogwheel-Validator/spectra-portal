package rpc

import (
	"context"
	"net/http"
	"os"
	"time"

	"buf.build/go/protovalidate"
	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"connectrpc.com/grpcreflect/v2"
	"connectrpc.com/otelconnect"
	pfmcp "github.com/Cogwheel-Validator/spectra-portal/pathfinder/mcp"
	"github.com/Cogwheel-Validator/spectra-portal/pathfinder/router"
	"github.com/Cogwheel-Validator/spectra-portal/pathfinder/router/denomresolver"
	"github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/handlers/common"
	v1handlers "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/handlers/v1"
	v2betahandlers "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/handlers/v2beta"
	v1connect "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v1/v1connect"
	v2betaconnect "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta/v2betaconnect"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/rs/zerolog"
)

// Logger is the package-level logger used by the RPC server. Use SetLogger to replace it.
var Logger zerolog.Logger

func init() {
	out := zerolog.ConsoleWriter{Out: os.Stderr, TimeFormat: time.RFC3339}
	Logger = zerolog.New(out).With().Timestamp().Logger()
}

// SetLogger allows setting a custom logger.
func SetLogger(l zerolog.Logger) {
	Logger = l
}

// ServerConfig holds configuration for the RPC server.
type ServerConfig struct {
	Address               string
	AllowedOrigins        []string
	EnableReflection      bool
	EnableMCP             bool   // serve the Model Context Protocol endpoint at /mcp
	EnableMCPBroadcast    bool   // expose the broadcast_signed_tx MCP tool
	MCPPublicURL          string // public base URL used in prepare_transfer's signing requests
	EnableMCPInlineUI     bool   // serve the experimental inline signer view
	EnableMetrics         bool
	RatePerMinute         *int
	MaxConcurrentRequests *int
	OTelConfig            *OTelConfig // OpenTelemetry configuration
	IpAddrDetect          string
	IpOptions             *[]string
}

// DefaultServerConfig returns a default server configuration.
func DefaultServerConfig() *ServerConfig {
	rateLimit := 0
	maxConcurrentRequests := 200
	return &ServerConfig{
		Address:               "localhost:8080",
		AllowedOrigins:        []string{"http://localhost:3000", "http://localhost:8080"},
		EnableReflection:      true,
		EnableMetrics:         true,
		RatePerMinute:         &rateLimit,
		MaxConcurrentRequests: &maxConcurrentRequests,
		OTelConfig:            DefaultOTelConfig(),
	}
}

// Server wraps the HTTP server and provides life-cycle management.
type Server struct {
	config       *ServerConfig
	httpServer   *http.Server
	otelShutdown func(context.Context) error
}

// NewServer creates a new RPC server with the given configuration.
func NewServer(
	ctx context.Context,
	config *ServerConfig,
	pathfinder *router.Pathfinder,
	denomResolver *denomresolver.DenomResolver,
) (*Server, error) {
	if config == nil {
		config = DefaultServerConfig()
	}

	var otelShutdown func(context.Context) error
	if config.OTelConfig != nil && (config.OTelConfig.EnableTracing || config.OTelConfig.EnableMetrics || config.OTelConfig.EnableLogs) {
		shutdown, err := NewOTelSDK(ctx, config.OTelConfig)
		if err != nil {
			Logger.Error().Err(err).Msg("Failed to initialize OpenTelemetry")
			// Don't fail the server, just continue without OTel
		} else {
			otelShutdown = shutdown
		}
	}

	mux := chi.NewMux()
	setupMiddleware(mux, config)
	setupRoutes(mux, config, pathfinder, denomResolver)

	p := new(http.Protocols)
	p.SetHTTP1(true)
	p.SetUnencryptedHTTP2(true) // This is needed to support the gRPC
	httpServer := &http.Server{
		Addr:              config.Address,
		Handler:           mux,
		Protocols:         p,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       0,
		WriteTimeout:      0,
		IdleTimeout:       120 * time.Second,
	}

	return &Server{
		config:       config,
		httpServer:   httpServer,
		otelShutdown: otelShutdown,
	}, nil
}

// Start begins serving RPC requests without TLS
func (s *Server) Start() error {
	s.logServerInfo("http")
	return s.httpServer.ListenAndServe()
}

// StartTLS begins serving RPC requests with TLS.
func (s *Server) StartTLS(certFile, keyFile string) error {
	s.logServerInfo("https")
	return s.httpServer.ListenAndServeTLS(certFile, keyFile)
}

// logServerInfo logs server startup information.
func (s *Server) logServerInfo(protocol string) {
	Logger.Info().
		Str("address", s.config.Address).
		Str("protocol", protocol).
		Msg("Spectra's Pathfinder RPC Server starting")

	Logger.Info().Msg("Available endpoints:")
	Logger.Info().Msg("\tRPC v1: /pathfinder.v1.PathfinderService/*")
	Logger.Info().Msg("\tRPC v2beta: /pathfinder.v2beta.FindPathService/* (unary + streaming)")
	Logger.Info().Msg("\tRPC v2beta: /pathfinder.v2beta.PathfinderQueryService/*")
	Logger.Info().Msg("\tHealth: /server/health")
	Logger.Info().Msg("\tReady: /server/ready")
	if s.config.EnableMCP {
		Logger.Info().Msg("\tMCP: " + pfmcp.Path)
	}

	if s.config.EnableMetrics || (s.config.OTelConfig != nil && s.config.OTelConfig.UsePrometheus) {
		Logger.Info().Msg("\tMetrics: /server/metrics")
	}

	if s.config.EnableReflection {
		Logger.Warn().Msg("\tReflection: enabled (consider disabling in production)")
	}
}

// Shutdown gracefully shuts down the server.
func (s *Server) Shutdown(ctx context.Context) error {
	Logger.Info().Msg("Shutting down RPC server...")

	// Shutdown HTTP server first.
	if err := s.httpServer.Shutdown(ctx); err != nil {
		Logger.Error().Err(err).Msg("Error shutting down HTTP server")
	}

	// Then shutdown OpenTelemetry to flush any pending telemetry.
	if s.otelShutdown != nil {
		if err := s.otelShutdown(ctx); err != nil {
			Logger.Error().Err(err).Msg("Error shutting down OpenTelemetry")
			return err
		}
	}

	Logger.Info().Msg("Server shutdown complete")
	return nil
}

func setupRoutes(
	mux *chi.Mux,
	config *ServerConfig,
	pathfinder *router.Pathfinder,
	denomResolver *denomresolver.DenomResolver,
) {
	addApiRoutes(mux, config)
	addConnectRoutes(mux, config, pathfinder, denomResolver)
}

// Add general routes that are relevant to health, readiness, and metrics.
func addApiRoutes(mux *chi.Mux, config *ServerConfig) {
	// Health/ready/metrics respond instantly so no timeout group needed.
	metricsEnabled := config.EnableMetrics || (config.OTelConfig != nil && config.OTelConfig.UsePrometheus)
	if metricsEnabled {
		mux.Handle("/server/metrics", promhttp.Handler())
		Logger.Info().Msg("Metrics endpoint enabled: /server/metrics")
	}
	mux.HandleFunc("/server/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"healthy","service":"pathfinder-rpc"}`))
	})
	mux.HandleFunc("/server/ready", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ready"}`))
	})
}

// splitMux routes selected procedures to a different router than the rest. It
// implements connecthttp.ServeMux.
type splitMux struct {
	grouped          chi.Router
	direct           chi.Router
	directProcedures map[string]struct{}
}

func (m splitMux) Handle(pattern string, h http.Handler) {
	if _, ok := m.directProcedures[pattern]; ok {
		m.direct.Handle(pattern, h)
		return
	}
	m.grouped.Handle(pattern, h)
}

func addConnectRoutes(
	mux *chi.Mux,
	config *ServerConfig,
	pathfinder *router.Pathfinder,
	denomResolver *denomresolver.DenomResolver,
) {
	// Bundle the dependencies shared by all versioned handlers.
	deps := common.Deps{
		Pathfinder:    pathfinder,
		DenomResolver: denomResolver,
		Logger:        Logger,
	}

	// Initialize protovalidate validator.
	validator, err := protovalidate.New()
	if err != nil {
		Logger.Warn().Err(err).Msg("Failed to initialize protovalidate, continuing without validation")
		validator = nil
	} else {
		Logger.Info().Msg("Protovalidate initialized successfully")
	}

	// Interceptors apply to every service registered on the server.
	interceptors := []connect.ServerInterceptor{
		recoverInterceptor(),
		loggingInterceptor(),
		noCacheInterceptor(),
	}
	if validator != nil {
		interceptors = append(interceptors, validationInterceptor(validator))
	}
	if config.OTelConfig != nil && config.OTelConfig.EnableTracing {
		otelInterceptor, err := otelconnect.NewServerInterceptor()
		if err != nil {
			Logger.Warn().Err(err).Msg("Failed to create OTEL interceptor, continuing without it")
		} else {
			interceptors = append(interceptors, otelInterceptor)
		}
	}

	server := connect.NewServer(interceptors...)
	v1connect.RegisterPathfinderServiceHandler(server, v1handlers.NewServer(deps))
	v2betaconnect.RegisterFindPathServiceHandler(server, v2betahandlers.NewFindPathServer(deps))
	v2betaconnect.RegisterPathfinderQueryServiceHandler(server, v2betahandlers.NewQueryServer(deps))
	if config.EnableReflection {
		grpcreflect.Register(server)
		Logger.Info().Msg("gRPC reflection enabled")
	}

	mux.Group(func(r chi.Router) {
		r.Use(middleware.Timeout(60 * time.Second))
		if config.MaxConcurrentRequests != nil && *config.MaxConcurrentRequests > 0 {
			r.Use(middleware.Throttle(*config.MaxConcurrentRequests))
		}
		// The streaming procedure is mounted directly on mux so it can live
		// outside the timeout/throttle group; everything else goes through r.
		connecthttp.Mount(splitMux{
			grouped: r,
			direct:  mux,
			directProcedures: map[string]struct{}{
				v2betaconnect.FindPathServiceFindPathStreamingProcedure: {},
			},
		}, server)
	})

	// MCP uses long-lived streams, so like the streaming RPC it sits outside
	// the timeout group; the concurrency throttle still applies.
	if config.EnableMCP {
		mcpHandler := pfmcp.Handler(pfmcp.NewServer(deps, pfmcp.Options{
			Version: "v2beta", Broadcast: config.EnableMCPBroadcast,
			PublicURL: config.MCPPublicURL, InlineUI: config.EnableMCPInlineUI,
		}))
		if config.MaxConcurrentRequests != nil && *config.MaxConcurrentRequests > 0 {
			mcpHandler = middleware.Throttle(*config.MaxConcurrentRequests)(mcpHandler)
		}
		mux.Handle(pfmcp.Path, mcpHandler)
		Logger.Info().Msg("MCP endpoint enabled: " + pfmcp.Path)
	}
}
