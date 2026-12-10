import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">KIT School System</h1>
      <Link href="/login" className="underline underline-offset-4">
        Log in
      </Link>
    </main>
  );
}
