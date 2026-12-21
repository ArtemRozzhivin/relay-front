import { formatCount } from '@/shared/lib';

export type AllowanceView = {
	used: string;
	ofLimit: string;
	amount: string;
	isOver: boolean;
};

export function allowanceView(used: number, limit: number): AllowanceView {
	const ofLimit = `of ${formatCount(limit)}`;

	return {
		used: formatCount(used),
		ofLimit,
		amount: `${formatCount(used)} ${ofLimit}`,
		isOver: used > limit,
	};
}
