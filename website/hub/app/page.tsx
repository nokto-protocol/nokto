import { Button } from '@/components/ui/button';

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="font-mono text-2xl font-medium tracking-tight text-foreground">Nokto</h1>
      <Button className="mt-4">Read the protocol</Button>
    </div>
  );
}
