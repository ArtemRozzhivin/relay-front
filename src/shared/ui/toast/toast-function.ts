import { type ExternalToast, toast as sonnerToast } from 'sonner';

// An error stays until it is dismissed: one gone after 4 s can go unread.
const ERROR_TOAST_OPTIONS: ExternalToast = {
	duration: Number.POSITIVE_INFINITY,
	closeButton: true,
};

const toast: typeof sonnerToast = Object.assign(
	(...args: Parameters<typeof sonnerToast>) => sonnerToast(...args),
	sonnerToast,
	{
		error: ((message, data) =>
			sonnerToast.error(message, {
				...ERROR_TOAST_OPTIONS,
				...data,
			})) satisfies typeof sonnerToast.error,
	},
);

export { toast };
