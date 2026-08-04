import type {ReactNode} from 'react';
import Image from 'next/image';

type AuthSplitLayoutProps = {
  children: ReactNode;
  image: string;
};

export function AuthSplitLayout({children, image}: AuthSplitLayoutProps) {
  return (
    <main className="min-h-screen bg-navy lg:grid lg:grid-cols-2">
      <div className="relative hidden min-h-screen overflow-hidden lg:block">
        <Image
          src={image}
          alt=""
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-navy/35 via-transparent to-navy/20"
          aria-hidden
        />
        <div
          className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-navy/55 to-transparent"
          aria-hidden
        />
      </div>

      <div className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </main>
  );
}
