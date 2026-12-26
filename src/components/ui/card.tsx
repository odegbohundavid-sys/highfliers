import type { HTMLAttributes } from "react";

export type CardTone = "white" | "grey" | "black";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
}

const toneClasses: Record<CardTone, string> = {
  white: "bg-hf-white text-hf-black border border-hf-border",
  grey: "bg-hf-grey text-hf-black border border-hf-border",
  black: "bg-hf-black text-hf-white border border-hf-black",
};

export function Card({
  tone = "white",
  className = "",
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-2xl p-6 sm:p-7 ${toneClasses[tone]} ${className}`}
      {...props}
    />
  );
}

export function CardHeader({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={`mb-4 space-y-1.5 ${className}`} {...props} />;
}

export function CardTitle({
  className = "",
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={`font-heading text-lg font-bold leading-snug ${className}`}
      {...props}
    />
  );
}

export function CardDescription({
  className = "",
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-sm leading-relaxed opacity-80 ${className}`} {...props} />
  );
}

export function CardContent({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={`space-y-4 ${className}`} {...props} />;
}

export function CardFooter({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`mt-6 flex flex-wrap items-center gap-3 ${className}`}
      {...props}
    />
  );
}
