import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-full border border-transparent p-2 text-center text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline: "border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-10 px-8",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

// Plain text of the button children, used for the hover copy.
function labelText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(labelText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return labelText(node.props.children);
  return "";
}

// Same hover motion as InteractiveHoverButton, but it takes children and
// works for any button size. The hover copy comes from a CSS pseudo-element
// so the label is in the DOM only once.
function ButtonHoverContent({
  children,
  icon = false,
}: {
  children: React.ReactNode;
  icon?: boolean;
}) {
  const label = labelText(children);
  if (icon) {
    return (
      <>
        <span className="relative z-10 inline-flex items-center justify-center transition-colors duration-300 group-hover:text-primary-foreground">
          {children}
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[20%] top-[40%] h-2 w-2 rounded-lg bg-primary transition-all duration-300 group-hover:left-[0%] group-hover:top-[0%] group-hover:h-full group-hover:w-full group-hover:scale-[1.8]"
        />
      </>
    );
  }

  return (
    <>
      <span className="inline-flex translate-x-1 items-center justify-center gap-2 whitespace-nowrap transition-all duration-300 group-hover:translate-x-12 group-hover:opacity-0">
        {children}
      </span>
      <span
        aria-hidden="true"
        data-label={label}
        className="pointer-events-none absolute top-0 z-10 flex h-full w-full translate-x-12 items-center justify-center gap-1.5 whitespace-nowrap text-primary-foreground opacity-0 transition-all duration-300 before:content-[attr(data-label)] group-hover:-translate-x-1 group-hover:opacity-100"
      >
        <ArrowRight />
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-[20%] top-[40%] h-2 w-2 rounded-lg bg-primary transition-all duration-300 group-hover:left-[0%] group-hover:top-[0%] group-hover:h-full group-hover:w-full group-hover:scale-[1.8]"
      />
    </>
  );
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }));
    const plain = variant === "link";

    if (asChild) {
      if (plain || !React.isValidElement<{ children?: React.ReactNode }>(children)) {
        return (
          <Slot className={classes} ref={ref} {...props}>
            {children}
          </Slot>
        );
      }
      const content = (
        <ButtonHoverContent icon={size === "icon"}>{children.props.children}</ButtonHoverContent>
      );
      const child = React.cloneElement(children, undefined, content);
      return (
        <Slot className={classes} ref={ref} {...props}>
          {child}
        </Slot>
      );
    }

    return (
      <button className={classes} ref={ref} {...props}>
        {plain ? children : <ButtonHoverContent icon={size === "icon"}>{children}</ButtonHoverContent>}
      </button>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants, ButtonHoverContent };
