import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/shared/utils';

// Bộ nút kiểu C (anh Vũ chọn 11/12/2026): kiểu nằm ở lớp .bn trong app/globals.css. 40px thường, 32px cỡ sm / xs.
// default = Chính (xanh đặc, tối đa 1 mỗi khối) · outline / secondary = Phụ · ghost = Nhẹ · destructive = Xoá (chữ đỏ) · danger = đỏ đặc (hộp xác nhận).
const buttonVariants = cva(
  "group/button bn shrink-0 cursor-pointer bg-clip-padding outline-none select-none disabled:pointer-events-none aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bn-p',
        outline: 'bn-s',
        secondary: 'bn-s',
        ghost: 'bn-q',
        destructive: 'bn-d',
        danger: 'bn-dd',
        link: 'bn-link',
      },
      size: {
        default: '',
        xs: "bn-sm [&_svg:not([class*='size-'])]:size-3.5",
        sm: "bn-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: '',
        icon: 'bn-icon',
        'icon-xs': 'bn-sm bn-icon',
        'icon-sm': 'bn-sm bn-icon',
        'icon-lg': 'bn-icon',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
