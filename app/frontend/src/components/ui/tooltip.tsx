import * as React from "react"
import { cn } from "@/lib/utils"

function Tooltip({ children }: React.PropsWithChildren) {
  return <>{children}</>
}

function TooltipTrigger({
  children,
  ...props
}: React.PropsWithChildren<React.HTMLAttributes<HTMLElement>>) {
  return (
    <span data-slot="tooltip-trigger" {...props}>
      {children}
    </span>
  )
}

function TooltipContent({
  className,
  children,
  hidden = true,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="tooltip-content"
      hidden={hidden}
      className={cn(
        "bg-popover text-popover-foreground rounded-md border px-2 py-1 text-xs shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { Tooltip, TooltipContent, TooltipTrigger }
