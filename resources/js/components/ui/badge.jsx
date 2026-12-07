import { cva } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
    {
        variants: {
            variant: {
                default: 'border-transparent bg-zinc-900 text-zinc-50',
                secondary: 'border-transparent bg-zinc-100 text-zinc-900',
                outline: 'border-zinc-200 text-zinc-900',
                success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
                destructive: 'border-red-200 bg-red-50 text-red-700',
                pink: 'border-pink-200 bg-pink-50 text-pink-800',
                blue: 'border-blue-200 bg-blue-50 text-blue-700',
            },
        },
        defaultVariants: {
            variant: 'default',
        },
    }
);

export function Badge({ className, variant, ...props }) {
    return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
