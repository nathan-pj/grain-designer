import { Component, type ReactNode, type ErrorInfo } from 'react';

export default class AppRecovery extends Component<{children: ReactNode}, {error: string | null}> {
 state = { error: null as string | null };
 static getDerivedStateFromError(error: Error) {
  return { error: error.message || 'Unexpected interface error' };
 }
 componentDidCatch(error: Error, info: ErrorInfo) {
  console.error('Grain interface error', error, info.componentStack);
 }
 render() {
  if (this.state.error) {
   return <main className="loading-state" role="alert">
    <h1>Grain couldn’t display this view</h1>
    <p>{this.state.error}</p>
    <button onClick={() => location.reload()}>Reload workspace</button>
   </main>;
  }
  return this.props.children;
 }
}
