export function formatMoney(amount, currency = 'IQD') {
  const num = Number(amount || 0);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);

  if (currency === 'USD') {
    return `$${formatted}`;
  }
  return `${formatted} د.ع`;
}

export function formatDateEn(dateVal) {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export const STATUS_META = {
  PAID: {
    label: 'مدفوع',
    bg: 'bg-[#2BB673]/15 text-[#2BB673] border-[#2BB673]/30',
    dot: 'bg-[#2BB673]',
  },
  PENDING: {
    label: 'متبقٍ',
    bg: 'bg-[#F59E0B]/15 text-[#D97706] border-[#F59E0B]/30',
    dot: 'bg-[#F59E0B]',
  },
  OVERDUE: {
    label: 'متأخر',
    bg: 'bg-[#E5484D]/15 text-[#E5484D] border-[#E5484D]/30',
    dot: 'bg-[#E5484D]',
  },
};
