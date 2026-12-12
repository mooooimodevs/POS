export function PageHead({ title, question }: { title: string; question: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-[26px] leading-8 font-medium tracking-[-0.025em] text-fg sm:text-[30px] sm:leading-9">{title}</h1>
      <p className="mt-1 text-[15px] leading-6 text-fg-muted">{question}</p>
    </div>
  );
}
