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

const FEEDBACK_MS = 2000;

const COPIED_MESSAGE = 'Copied';
const SELECTED_MESSAGE =
	"Couldn't copy. The text is selected: copy it by hand.";

type CopyStatus = 'idle' | 'copied' | 'selected';

export type CopyButtonVariant = 'ghost' | 'outline';

interface CopyButtonProps {
	value: string;
	targetRef: RefObject<HTMLElement | null>;
	label?: string;
	showLabel?: boolean;
	variant?: CopyButtonVariant;
	className?: string;
}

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

export function CopyButton({
	value,
	targetRef,
	label = 'Copy',
	showLabel = false,
	variant = 'ghost',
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
				variant={variant}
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
