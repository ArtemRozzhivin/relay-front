'use client';

import {
	Component,
	type ErrorInfo,
	type JSX,
	type ReactNode,
	useEffect,
	useId,
} from 'react';
import { TriangleAlert } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';

import { Button } from '../button';
import { H1, Text } from '../text';

interface Props {
	children: ReactNode;
	fallback?: ReactNode;
	// A change of it, such as a new pathname, renders the children again after a crash.
	resetKey?: unknown;
}

interface State {
	hasError: boolean;
	error: Error | null;
}

function CrashFallback({ error }: { error: Error | null }): JSX.Element {
	const headingId = useId();

	// The crash took the focused control with it: the heading takes focus, so it is read out.
	useEffect(() => {
		document.getElementById(headingId)?.focus();
	}, [headingId]);

	return (
		<div className="flex min-h-screen items-center justify-center bg-background p-6">
			<div className="max-w-md rounded-lg bg-card p-8 text-center text-card-foreground shadow-lg">
				<div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-status-failed">
					<TriangleAlert
						aria-hidden="true"
						className="size-8 text-status-failed-foreground"
					/>
				</div>
				<H1 id={headingId} tabIndex={-1} className="mb-2 outline-none">
					Something went wrong
				</H1>
				<Text size="md" variant="secondary" className="mb-6">
					An error occurred. Reload the page, or go to the overview.
				</Text>
				{process.env.NODE_ENV === 'development' && error && (
					<details className="mb-4 rounded bg-muted p-4 text-left">
						<summary className="cursor-pointer font-semibold text-foreground">
							Error details
						</summary>
						<pre className="mt-2 overflow-auto text-xs text-destructive-text">
							{error.toString()}
						</pre>
					</details>
				)}
				<div className="flex flex-wrap justify-center gap-3">
					<Button
						type="button"
						size="xl"
						rounded="lg"
						onClick={() => window.location.reload()}
					>
						Reload page
					</Button>
					<Button asChild variant="outline" size="xl" rounded="lg">
						{/* A full load, so nothing of the crashed page is kept. */}
						<a href={ROUTING_PATH.HOME}>Go to the overview</a>
					</Button>
				</div>
			</div>
		</div>
	);
}

export class ErrorBoundary extends Component<Props, State> {
	constructor(props: Props) {
		super(props);
		this.state = {
			hasError: false,
			error: null,
		};
	}

	static getDerivedStateFromError(error: Error): State {
		return {
			hasError: true,
			error,
		};
	}

	componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
		console.error('ErrorBoundary caught an error:', error, errorInfo);
	}

	componentDidUpdate(prevProps: Props): void {
		if (
			this.state.hasError &&
			!Object.is(prevProps.resetKey, this.props.resetKey)
		) {
			this.setState({ hasError: false, error: null });
		}
	}

	render(): ReactNode {
		if (this.state.hasError) {
			return this.props.fallback ?? <CrashFallback error={this.state.error} />;
		}
		return this.props.children;
	}
}
