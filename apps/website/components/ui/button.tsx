import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-none font-display text-[10px] uppercase tracking-wider whitespace-nowrap transition-[transform,box-shadow,background-color,color] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-cyan disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[4px_4px_0_0_#000] hover:bg-neon-yellow active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_0_#000]",
        destructive:
          "bg-destructive text-white shadow-[4px_4px_0_0_#000] hover:bg-destructive/85 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_0_#000]",
        outline:
          "border-2 border-neon-cyan bg-background text-neon-cyan shadow-[4px_4px_0_0_#000] hover:bg-neon-cyan hover:text-background active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_0_#000]",
        secondary:
          "bg-secondary text-secondary-foreground shadow-[4px_4px_0_0_#000] hover:bg-accent active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_0_#000]",
        ghost: "hover:bg-accent hover:text-neon-cyan",
        link: "text-neon-cyan underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 px-2 text-[8px] has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 text-[9px] has-[>svg]:px-2.5",
        lg: "h-14 px-8 text-xs has-[>svg]:px-6",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
