'use client';

interface StatusCardProps {
  title: string;
  value: string | number;
  label?: string | React.ReactNode;
  color: 'green' | 'yellow' | 'red' | 'blue';
  icon?: string;
}

export default function StatusCard({ title, value, label, color }: StatusCardProps) {
  const getStatusColor = () => {
    if (color === 'red') return 'border-black';
    if (color === 'yellow') return 'border-gray-500';
    return 'border-gray-300';
  };

  return (
    <div className={`border border-gray-200 bg-white rounded-2xl p-8 transition-all hover:shadow-lg hover:border-black`}>
      <div>
        <h3 className="text-xs font-medium uppercase tracking-widest text-gray-500 mb-4">
          {title}
        </h3>
        <div className={`text-5xl font-light text-black mb-2`}>
          {value}
        </div>
        {label && (
          <div className="text-sm text-gray-500 font-light">
            {label}
          </div>
        )}
      </div>
    </div>
  );
}

