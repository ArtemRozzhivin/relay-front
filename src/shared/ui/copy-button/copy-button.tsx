'use client';

import {
	type JSX,
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from 'react';
import { Check, Copy } from 'lucide-react';

import { Button } from '../button';

// Long enough to notice the check mark, short enough that a second copy shows feedback again.
const FEEDBACK_MS = 2000;

const COPIED_MESSAGE = 'Copied';
const SELECTED_MESSAGE =
	"Couldn't copy. The text is selected: copy it by hand.";

type CopyStatus = 'idle' | 'copied' | 'selected';

interface CopyButtonProps {
	/** The text written to the clipboard. */
	value: string;
	/**
	 * The element that shows `value` on screen. When the clipboard refuses, its
	 * text is selected so the user can copy it by hand.
	 */
	targetRef: RefObject<HTMLElement | null>;
	/** The button's accessible name, and its visible text with `showLabel`. */
	label?: string;
	/** Show `label` beside the icon instead of an icon-only button. */
	showLabel?: boolean;
	className?: string;
}

/**
 * Selects the text of `element`: the value of an input or textarea (focused,
 * so the selection shows), or every child of any other element.
 */
function selectText(element: HTMLElement | null): void {
	if (!element) return;
	if (
		element instanceof HTMLInputElement ||
		element instanceof HTMLTextAreaElement
	) {
		element.focus();
		element.select();
		return;
	}
	window.getSelection()?.selectAllChildren(element);
}

/**
 * Copies `value` with `navigator.clipboard.writeText`.
 *
 * On success the icon turns into a check mark and a polite live region says
 * "Copied". When the clipboard is missing (outside a secure context, e.g. plain
 * http on a LAN address) or refuses, the text of `targetRef` is selected
 * instead and the live region says so. Feedback clears after two seconds.
 */
export function CopyButton({
	value,
	targetRef,
	label = 'Copy',
	showLabel = false,
	className,
}: CopyButtonProps): JSX.Element {
	const [status, setStatus] = useState<CopyStatus>('idle');
	const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => () => clearTimeout(resetTimer.current), []);

	const showFeedback = useCallback((next: CopyStatus) => {
		clearTimeout(resetTimer.current);
		setStatus(next);
		resetTimer.current = setTimeout(() => setStatus('idle'), FEEDBACK_MS);
	}, []);

	const handleClick = async (): Promise<void> => {
		try {
			if (!navigator.clipboard) throw new Error('Clipboard unavailable');
			await navigator.clipboard.writeText(value);
			showFeedback('copied');
		} catch {
			selectText(targetRef.current);
			showFeedback('selected');
		}
	};

	const Icon = status === 'copied' ? Check : Copy;

	return (
		<>
			<Button
				type="button"
				variant="ghost"
				size={showLabel ? 'xs' : 'icon-xs'}
				aria-label={showLabel ? undefined : label}
				onClick={handleClick}
				className={className}
			>
				<Icon aria-hidden="true" />
				{showLabel ? label : null}
			</Button>
			<span role="status" aria-live="polite" className="sr-only">
				{status === 'copied' ? COPIED_MESSAGE : null}
				{status === 'selected' ? SELECTED_MESSAGE : null}
			</span>
		</>
	);
}
