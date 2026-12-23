interface StatCardProps {
  label: string;
  value: string;
  delta?: string;
}

export function StatCard({ label, value, delta }: StatCardProps) {
  return (
    <div className="p-card p-stat">
      <small>{label}</small>
      <strong>{value}</strong>
      {delta && <span className="p-stat__delta">{delta}</span>}
    </div>
  );
}
