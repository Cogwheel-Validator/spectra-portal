import Image, { type ImageProps } from "next/image";

type ThemedImageProps = Omit<ImageProps, "src"> & {
    /** Image shown on the dark theme. */
    darkSrc: ImageProps["src"];
    /** Image shown on the light theme. */
    lightSrc: ImageProps["src"];
};

/**
 * Renders both variants and lets CSS pick one from `<html data-theme>`, which
 * next-themes sets before first paint. No JS state, so no hydration mismatch
 * and no wrong-variant flash.
 */
export function ThemedImage({ darkSrc, lightSrc, alt, className, ...props }: ThemedImageProps) {
    return (
        <>
            <Image
                src={darkSrc}
                alt={alt}
                className={`${className ?? ""} in-data-[theme=light]:hidden`}
                {...props}
            />
            <Image
                src={lightSrc}
                alt={alt}
                className={`${className ?? ""} hidden in-data-[theme=light]:block`}
                {...props}
            />
        </>
    );
}
