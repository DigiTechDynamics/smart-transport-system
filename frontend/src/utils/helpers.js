import { format, formatDistanceToNow, isAfter } from 'date-fns';

export const formatDate       = (d) => format(new Date(d), 'dd MMM yyyy');
export const formatDateTime   = (d) => format(new Date(d), 'dd MMM yyyy, HH:mm');
export const formatTime       = (d) => format(new Date(d), 'HH:mm');
export const timeAgo          = (d) => formatDistanceToNow(new Date(d), { addSuffix: true });
export const isFuture         = (d) => isAfter(new Date(d), new Date());

export const formatCurrency = (amount, currency = 'USD') =>
  `${currency} ${parseFloat(amount).toFixed(2)}`;

export const statusColor = (status) => {
  const map = {
    CONFIRMED:          'badge-success',
    BOARDED:            'badge-info',
    COMPLETED:          'badge-purple',
    CANCELLED:          'badge-error',
    FAILED:             'badge-error',
    PENDING:            'badge-warning',
    PAYMENT_PROCESSING: 'badge-warning',
    SCHEDULED:          'badge-success',
    BOARDING:           'badge-info',
    DEPARTED:           'badge-purple',
  };
  return map[status] || 'badge-gray';
};

export const statusLabel = (status) => {
  const map = {
    CONFIRMED:          'Confirmed',
    BOARDED:            'Boarded',
    COMPLETED:          'Completed',
    CANCELLED:          'Cancelled',
    FAILED:             'Failed',
    PENDING:            'Pending',
    PAYMENT_PROCESSING: 'Processing',
    SCHEDULED:          'Scheduled',
    BOARDING:           'Boarding',
    DEPARTED:           'Departed',
  };
  return map[status] || status;
};

export const getInitials = (name = '') =>
  name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);

export const classNames = (...classes) => classes.filter(Boolean).join(' ');
