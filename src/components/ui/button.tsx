/*
From Uiverse.io by cssbuttons-io - https://uiverse.io/cssbuttons-io/stale-rattlesnake-87
MIT License, Copyright (c) cssbuttons-io (cssbuttons.io)
*/
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-[45px] border-0 bg-clip-padding text-[12px] font-medium uppercase tracking-[2.5px] whitespace-nowrap transition-all duration-300 ease-out outline-none select-none cursor-pointer focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-white text-[#1b1c19] shadow-[0_8px_15px_rgba(0,0,0,0.1)] hover:-translate-y-[7px] hover:bg-[#24402f] hover:text-white hover:shadow-[0_15px_20px_rgba(36,64,47,0.35)] active:-translate-y-px dark:bg-card dark:text-foreground dark:shadow-[0_8px_15px_rgba(0,0,0,0.35)] dark:hover:bg-[#2f5a41] dark:hover:text-white dark:hover:shadow-[0_15px_20px_rgba(47,90,65,0.45)]",
        outline:
          "bg-white text-[#1b1c19] shadow-[0_8px_15px_rgba(0,0,0,0.1)] hover:-translate-y-[7px] hover:bg-[#24402f] hover:text-white hover:shadow-[0_15px_20px_rgba(36,64,47,0.35)] active:-translate-y-px dark:bg-card dark:text-foreground dark:shadow-[0_8px_15px_rgba(0,0,0,0.35)] dark:hover:bg-[#2f5a41] dark:hover:text-white",
        secondary:
          "bg-white text-[#1b1c19] shadow-[0_8px_15px_rgba(0,0,0,0.1)] hover:-translate-y-[7px] hover:bg-[#24402f] hover:text-white hover:shadow-[0_15px_20px_rgba(36,64,47,0.35)] active:-translate-y-px dark:bg-card dark:text-foreground dark:shadow-[0_8px_15px_rgba(0,0,0,0.35)] dark:hover:bg-[#2f5a41] dark:hover:text-white",
        ghost:
          "rounded-lg text-[14px] tracking-normal normal-case shadow-none hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-white text-destructive shadow-[0_8px_15px_rgba(0,0,0,0.1)] hover:-translate-y-[7px] hover:bg-destructive hover:text-white hover:shadow-[0_15px_20px_rgba(220,38,38,0.35)] active:-translate-y-px dark:bg-card dark:text-red-400 dark:shadow-[0_8px_15px_rgba(0,0,0,0.35)] dark:hover:bg-destructive dark:hover:text-white",
        link: "rounded-lg text-[14px] tracking-normal normal-case text-primary underline-offset-4 shadow-none hover:underline",
      },
      size: {
        default:
          "px-[3em] py-[1.3em] has-data-[icon=inline-end]:pr-[2.5em] has-data-[icon=inline-start]:pl-[2.5em]",
        xs: "px-4 py-2 text-[11px] tracking-[1.5px]",
        sm: "px-[1.75em] py-[0.9em]",
        lg: "px-[3.2em] py-[1.4em]",
        icon: "size-8 rounded-lg tracking-normal normal-case shadow-none",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] tracking-normal normal-case shadow-none [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] tracking-normal normal-case shadow-none",
        "icon-lg": "size-9 rounded-lg tracking-normal normal-case shadow-none",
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
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
