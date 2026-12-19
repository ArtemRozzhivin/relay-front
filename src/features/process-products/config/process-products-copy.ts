import { ENRICHMENT_STATE_LABELS } from '@/entities/product';

import { type CountNoun, formatCount, nounFor } from '@/shared/lib';

import { PRODUCT_ACTION_LIMITS, type ProductAction } from './product-actions';

const PRODUCT: CountNoun = { one: 'product', other: 'products' };
const JOB: CountNoun = { one: 'job', other: 'jobs' };

const count = (value: number, noun: CountNoun): string =>
	`${formatCount(value)} ${nounFor(value, noun)}`;

export const productCount = (value: number): string => count(value, PRODUCT);

const jobCount = (value: number): string => count(value, JOB);

const COULD_NOT_ENRICH = `“${ENRICHMENT_STATE_LABELS.failed}”`;

const NOT_ENRICHED = `“${ENRICHMENT_STATE_LABELS.pending}”`;

const ACTION_JOBS: Record<ProductAction, string> = {
	enrich: 'enrichment jobs',
	images: 'image jobs',
};

export const PROCESS_PRODUCTS_COPY = {
	enrich: 'Enrich with AI',
	images: 'Process images',
	cancel: 'Cancel',
	close: 'OK',
	dismiss: 'Dismiss',
	seeJobs: 'See them in Jobs',
	checkingAllowance: 'Checking how many AI products are left this month…',
	checkingConfirm: 'Checking your allowance…',
	allHeldTitle: 'No AI products free right now',
	allHeld:
		'The rest of this month’s AI products are set aside for products already on their way, so nothing is sent: send these when those jobs finish.',
	seeImport: 'See the import',
	allowanceUnknown:
		'How many AI products are left this month couldn’t be checked, so nothing is sent until it is.',
	allowanceError: 'Couldn’t check the AI allowance',
	nothingToEnrich: 'Nothing to enrich',
	noAllowanceLeft: 'No AI products left this month',
	nothingSent: 'Nothing was sent.',
	capReached: (action: ProductAction): string =>
		`Relay is already working on ${formatCount(PRODUCT_ACTION_LIMITS[action].maxBatches)} ${ACTION_JOBS[action]}, the most it takes at once.`,
	rateLimited: 'Relay is taking too many requests right now.',
	importRunning:
		'An import is still enriching and processing products. Wait until it finishes.',
} as const;

const staySelected = (products: number): string =>
	`${productCount(products)} ${products === 1 ? 'stays' : 'stay'} selected`;

const ACTION_STARTED: Record<ProductAction, string> = {
	enrich: 'Enrichment',
	images: 'Image processing',
};

export const enrichTitle = (products: number): string =>
	`Enrich ${productCount(products)} with AI?`;

export const enrichConfirm = (products: number): string =>
	`Enrich ${productCount(products)}`;

export const enrichUses = (
	products: number,
	jobs: number,
	left: number,
	plan: string,
): string =>
	`They go to the AI in ${jobCount(jobs)} and use ${formatCount(products)} of the ${formatCount(left)} AI products left on your ${plan} plan this month.`;

export const enrichOverAllowance = (
	sent: number,
	over: number,
	left: number,
	plan: string,
	resetsOn: string,
): string =>
	`Only ${formatCount(left)} AI products are left on your ${plan} plan this month, so ${formatCount(sent)} are sent and the other ${formatCount(over)} stay selected: sent past the allowance, they would come back as ${COULD_NOT_ENRICH}. It resets on ${resetsOn}.`;

export const pastAllowance = (over: number, resetsOn: string): string =>
	`The other ${productCount(over)} ${over === 1 ? 'is' : 'are'} past this month’s AI allowance and ${over === 1 ? 'stays' : 'stay'} selected: sent, ${over === 1 ? 'it' : 'they'} would come back as ${COULD_NOT_ENRICH}. It resets on ${resetsOn}.`;

export const setAside = (products: number): string =>
	`${formatCount(products)} more ${products === 1 ? 'is' : 'are'} set aside for products already on their way.`;

export const allowanceUsed = (
	limit: number,
	plan: string,
	resetsOn: string,
): string =>
	`Your ${plan} plan’s ${formatCount(limit)} AI products for this month are used, so nothing is sent: products past the allowance come back as ${COULD_NOT_ENRICH}. It resets on ${resetsOn}.`;

export const overBatchCap = (action: ProductAction, over: number): string =>
	`Relay works on at most ${formatCount(PRODUCT_ACTION_LIMITS[action].maxBatches)} ${ACTION_JOBS[action]} at once, so ${staySelected(over)} for when these finish.`;

export const alreadyEnriched = (products: number): string =>
	`${formatCount(products)} already enriched ${products === 1 ? 'is' : 'are'} skipped.`;

export const alreadyOnTheirWay = (products: number): string =>
	`${formatCount(products)} already on ${products === 1 ? 'its' : 'their'} way ${products === 1 ? 'is' : 'are'} skipped.`;

export const waitingForUnanswered = (products: number): string =>
	`${staySelected(products)}: an earlier send with ${products === 1 ? 'it' : 'them'} got no answer and may have started, so ${products === 1 ? 'it goes' : 'they go'} again only with every product of that send selected.`;

export const upgradeOffer = (perMonth: number): string =>
	`Upgrade for ${formatCount(perMonth)} a month`;

export const started = (
	action: ProductAction,
	products: number,
	jobs: number,
): string =>
	`${ACTION_STARTED[action]} started for ${productCount(products)} in ${jobCount(jobs)}.`;

export const sending = (action: ProductAction, jobs: number): string =>
	`Sending ${jobCount(jobs)} for ${ACTION_STARTED[action].toLowerCase()}…`;

export const sendingProgress = (sent: number, total: number): string =>
	`Sent ${formatCount(sent)} of ${jobCount(total)}…`;

export const mayHaveStarted = (job: number): string =>
	`Job ${formatCount(job)} may have started: sending it again won’t start it twice.`;

export const unsentKept = (products: number, when: string): string =>
	`${productCount(products)} ${products === 1 ? 'wasn’t' : 'weren’t'} sent and stay selected: send them ${when}.`;

export const UNSENT_WHEN = {
	cap: 'when some of those jobs finish',
	'rate-limit': 'once the wait is over',
	error: 'again',
} as const;

export const keptOverAllowance = (products: number): string =>
	`${staySelected(products)}: this month’s AI allowance doesn’t cover ${products === 1 ? 'it' : 'them'}.`;

export const skippedOnTheirWay = (products: number): string =>
	`${formatCount(products)} ${products === 1 ? 'was' : 'were'} already on ${products === 1 ? 'its' : 'their'} way.`;

export const skippedAlreadyEnriched = (products: number): string =>
	`${formatCount(products)} ${products === 1 ? 'was' : 'were'} already enriched.`;

export const skippedHasImage = (products: number): string =>
	`${formatCount(products)} already had ${products === 1 ? 'its' : 'their'} image.`;

export const skippedNoImageLink = (products: number): string =>
	`${formatCount(products)} had no image link.`;

export const photoResets = (products: number): string =>
	`${productCount(products)} enriched without a photo will read ${NOT_ENRICHED} once ${products === 1 ? 'its' : 'their'} photo is made: enrich ${products === 1 ? 'it' : 'them'} again to use it.`;
