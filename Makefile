.PHONY:
	setup
	setup-hooks
	generate-proto
	generate-openapi
	generate-config
	generate-config-c
	validate-config
	build-pathfinder
	build-signer
	build-signer-all
	build-signer-linux-amd64
	build-signer-linux-arm64
	build-signer-darwin-amd64
	build-signer-darwin-arm64
	build-signer-windows-amd64
	signer-checksums
	clean-signer
	build-client
	vulncheck-all
	lint-all
	lint-go
	lint-js
	lint-commits
	vulncheck-js
	vulncheck-go
	test-e2e
	test
	gotest-coverage

# Sets up everything needed for local development
setup: setup-hooks
	@echo "Development environment set up successfully!"
	# Add later more setup steps

# Installs the git hooks (commit-msg linting, etc.) via lefthook
# This check requires the following clis to be installed:
#   - lefthook:   https://github.com/evilmartians/lefthook (go install github.com/evilmartians/lefthook/v2@latest)
#   - cocogitto:  https://github.com/cocogitto/cocogitto (cargo install --locked cocogitto)
#   - koji:       https://github.com/cococonscious/koji (cargo install --locked koji)
#   - typos:      https://github.com/crate-ci/typos (cargo install --locked typos-cli)
setup-hooks:
	@echo "Installing git hooks..."
	lefthook install
	@echo "Git hooks installed successfully!"

# Generate the protobuf files for the RPC server and client app
generate-proto:
	@echo "Generating protobuf files for the rpc server..."
	cd proto && \
	buf generate && \
	GIT_LFS_SKIP_SMUDGE=1 buf generate --template buf.gen.osmosis.yaml && \
	GIT_LFS_SKIP_SMUDGE=1 buf generate --template buf.gen.injective.yaml
	@echo "Protobuf files generated successfully!"

# Generate OpenAPI 3.1 specs for the pathfinder RPC (v1 and v2beta) from proto definitions
generate-openapi:
	@echo "Generating OpenAPI specs for the pathfinder RPC..."
	cd proto && \
	buf generate --template buf.gen.openapi.v1.yaml && \
	buf generate --template buf.gen.openapi.v2beta.yaml
	@echo "OpenAPI specs generated successfully!"


# Generate the config files for the client app and pathfinder backend
generate-config:
	@echo "Generating config file for the client app and pathfinder backend..."
	go run config_manager/cmd/generate/main.go \
		-input ./chain_configs \
		-copy-icons ./client_app/public/

# Generate the config file for the client app and pathfinder using the already stored ibc and keplr registry
generate-config-l:
	@echo "Generating config file for the client app and pathfinder backend using the already stored ibc and keplr registry..."
	go run config_manager/cmd/generate/main.go \
		-input ./chain_configs \
		-local-registry-cache ./ibc-registry \
		-local-keplr-cache ./keplr-registry \
		-use-local-data \
		-copy-icons ./client_app/public/

# Validate the config files for the client app and pathfinder backend
validate-config:
	@echo "Validating chain configs..."
	go run config_manager/cmd/generate/main.go \
		-input ./chain_configs \
		-validate-only

# Build the pathfinder rpc binary
build-pathfinder:
	@echo "Building pathfinder rpc binary..."
	GOTOOLCHAIN=auto go build -ldflags="-s -w" -o build/pathfinder-rpc ./pathfinder/cmd/main.go
	@echo "Pathfinder rpc binary built successfully!"

# ---- pathfinder-sign: the local signing program (see docs/PATHFINDER_SIGN.md) ----
# It holds no keys; it serves the signer page on 127.0.0.1 so the user's browser wallet can sign.
# Pure Go, no cgo, so every target cross-compiles from any host.
# Override the version with: make build-signer-all SIGNER_VERSION=1.2.3
SIGNER_VERSION ?= dev
SIGNER_LDFLAGS := -s -w -X main.version=$(SIGNER_VERSION)
SIGNER_OUT := build/pathfinder-sign-$(SIGNER_VERSION)

# Build pathfinder-sign for the machine running make
build-signer:
	@echo "Building pathfinder-sign for the host platform..."
	GOTOOLCHAIN=auto CGO_ENABLED=0 go build -trimpath -ldflags="$(SIGNER_LDFLAGS)" -o build/pathfinder-sign ./signer/cmd
	@echo "Built build/pathfinder-sign"

build-signer-linux-amd64:
	GOTOOLCHAIN=auto CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="$(SIGNER_LDFLAGS)" -o $(SIGNER_OUT)-linux-amd64 ./signer/cmd

build-signer-linux-arm64:
	GOTOOLCHAIN=auto CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="$(SIGNER_LDFLAGS)" -o $(SIGNER_OUT)-linux-arm64 ./signer/cmd

# macOS: Intel and Apple silicon
build-signer-darwin-amd64:
	GOTOOLCHAIN=auto CGO_ENABLED=0 GOOS=darwin GOARCH=amd64 go build -trimpath -ldflags="$(SIGNER_LDFLAGS)" -o $(SIGNER_OUT)-darwin-amd64 ./signer/cmd

build-signer-darwin-arm64:
	GOTOOLCHAIN=auto CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -trimpath -ldflags="$(SIGNER_LDFLAGS)" -o $(SIGNER_OUT)-darwin-arm64 ./signer/cmd

build-signer-windows-amd64:
	GOTOOLCHAIN=auto CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="$(SIGNER_LDFLAGS)" -o $(SIGNER_OUT)-windows-amd64.exe ./signer/cmd

# SHA-256 checksums of every pathfinder-sign binary of this version
signer-checksums:
	cd build && sha256sum pathfinder-sign-$(SIGNER_VERSION)-* | grep -v checksums > pathfinder-sign-$(SIGNER_VERSION)-checksums.txt
	@cat build/pathfinder-sign-$(SIGNER_VERSION)-checksums.txt

# Build pathfinder-sign for Linux, macOS and Windows, plus checksums
# Clean, build, checksum run in that order even under make -j; the builds
# themselves still run in parallel.
SIGNER_TARGETS := build-signer-linux-amd64 build-signer-linux-arm64 build-signer-darwin-amd64 build-signer-darwin-arm64 build-signer-windows-amd64
build-signer-all:
	$(MAKE) clean-signer
	$(MAKE) $(SIGNER_TARGETS)
	$(MAKE) signer-checksums
	@echo "pathfinder-sign $(SIGNER_VERSION) built for all platforms in build/"

clean-signer:
	rm -f build/pathfinder-sign build/pathfinder-sign-$(SIGNER_VERSION)-*

build-client:
	@echo "Building the client app..."
	cd client_app && pnpm install --frozen-lockfile && pnpm run build
	@echo "Client app built successfully!"

# This check requires the golangci-lint cli to be installed
lint-all:
	@echo "Linting all files..."
	GOTOOLCHAIN=auto golangci-lint run ./... && \
	cd client_app && \
	pnpm run lint
	@echo "All files linted successfully!"

# This check requires the golangci-lint cli to be installed
lint-go:
	@echo "Linting go files..."
	golangci-lint run ./...
	@echo "Go files linted successfully!"

lint-js:
	@echo "Linting js files..."
	cd client_app && \
	pnpm run lint
	@echo "Js files linted successfully!"

# Lints commit messages on the current branch against Conventional Commits
# This check requires the cocogitto and typos clis to be installed (see setup-hooks)
lint-commits:
	@echo "Linting commit messages..."
	cog check
	@for sha in $$(git rev-list HEAD); do \
		git show -s --format=%B "$$sha" > /tmp/spectra-commit-msg.txt; \
		scripts/require-scope.sh /tmp/spectra-commit-msg.txt || exit 1; \
	done
	git log --format=%B > /tmp/spectra-commit-msgs.txt
	typos /tmp/spectra-commit-msgs.txt
	@echo "Commit messages linted successfully!"

vulncheck-js:
	@echo "Vulnerability checking js files..."
	cd client_app && \
	pnpm audit
	@echo "Js files vulnerability checked successfully!"

# This check requires the vulncheck cli to be installed
vulncheck-all:
	@echo "Vulnerability checking all files..."
	govulncheck ./...
	cd client_app && \
	pnpm audit
	@echo "All files vulnerability checked successfully!"

# This check requires the semgrep cli to be installed
# And it also requires to have an account
vulncheck-semgrep-ci:
	@echo "Vulnerability checking all files with semgrep..."
	semgrep ci
	@echo "All files vulnerability checked successfully with semgrep!"

# This check requires the semgrep cli to be installed
vulncheck-semgrep-local:
	@echo "Vulnerability checking all files with semgrep..."
	semgrep scan
	@echo "All files vulnerability checked successfully with semgrep!"

# This check requires the govulncheck cli to be installed
vulncheck-go:
	@echo "Vulnerability checking go files..."
	GOTOOLCHAIN=auto govulncheck ./...
	@echo "Go files vulnerability checked successfully!"

# This check requires the snyk cli to be installed
snyk-local:
	@echo "Vulnerability checking all files with snyk..."
	snyk test --all-projects
	@echo "All files vulnerability checked successfully with snyk!"

# Runs the e2e suite against a running pathfinder, including TestAllTrades,
# which requests every token pair the server knows about.
#   DELAY - optional pause before each request that quotes a swap, as a Go
#           duration. Empty (default) sends them back to back; set it when the
#           server uses the public, rate limited SQS:   make test-e2e DELAY=2s
#   RUN   - optional -run pattern to run a part of the suite:
#           make test-e2e RUN='TestAllTrades/osmosis-1/cosmoshub-4'
#   SHORT - set to 1 to skip TestAllTrades:        make test-e2e SHORT=1
DELAY ?=
RUN ?=
SHORT ?=
test-e2e:
	@echo "Running e2e tests..."
	@read -p "Enter whole URL to working instance of pathfinder (example http://localhost:8080): " URL && \
	E2E_PATHFINDER_URL=$$URL E2E_REQUEST_DELAY=$(DELAY) go test -tags=e2e ./pathfinder/e2e/... -v -timeout 0 \
		$(if $(RUN),-run '$(RUN)') $(if $(SHORT),-short)
	@echo "E2e tests completed successfully!"

test:
	@echo "Running tests..."
	go test -v ./... && \
	cd client_app && pnpm test
	@echo "Tests completed successfully!"

gotest-coverage:
	@echo "Running tests with coverage..."
	go test -covermode=atomic -coverprofile=coverage.out -coverpkg=./... ./...
	@echo "Tests with coverage completed successfully!"
	@echo "Coverage report:"
	{ head -1 coverage.out; tail -n +2 coverage.out | grep -Ev '\.pb\.go:|\.connect\.go:'; } > coverage.filtered.out
	mv coverage.filtered.out coverage.out
	go tool cover -func=coverage.out
