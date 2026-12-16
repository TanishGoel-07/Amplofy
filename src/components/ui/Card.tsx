import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverLift?: boolean;
}

export function Card({ children, hoverLift = false, className = '', ...props }: CardProps) {
  return (
    <div
      className={`bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800/80 p-4 transition-all duration-200 text-slate-900 dark:text-slate-100 ${
        hoverLift
          ? 'hover:-translate-y-1 hover:shadow-lg hover:border-teal-500/40 dark:hover:border-teal-500/40'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export interface CardImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  aspectRatio?: '4/3' | '16/9' | 'square';
  containerClassName?: string;
}

export function CardImage({
  aspectRatio = '4/3',
  className = '',
  containerClassName = '',
  alt,
  ...props
}: CardImageProps) {
  const aspectClass = {
    '4/3': 'aspect-[4/3]',
    '16/9': 'aspect-[16/9]',
    square: 'aspect-square',
  }[aspectRatio];

  return (
    <div className={`w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800 ${aspectClass} ${containerClassName}`}>
      <img
        alt={alt || 'Card image'}
        className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${className}`}
        loading="lazy"
        {...props}
      />
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`mb-3 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '', ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={`font-bold text-slate-900 dark:text-white leading-tight ${className}`} {...props}>
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = '', ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed ${className}`} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={className} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between ${className}`} {...props}>
      {children}
    </div>
  );
}

export default Card;
