import { Component, type ReactNode } from 'react';
import { Stage } from './scene/Stage';
import { ChapterCard } from './ui/ChapterCard';
import { Header } from './ui/Header';
import { Labels } from './ui/Labels';
import { Nav } from './ui/Nav';
import { useTour } from './ui/useTour';
import { useUrlAndKeys } from './ui/useUrlAndKeys';

/** Shows a plain message instead of a blank page when WebGL is not available. */
class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div className="fallback">This page needs WebGL to show the bearing.</div> : this.props.children;
  }
}

export function App() {
  useUrlAndKeys();
  useTour();
  return (
    <>
      <WebGLBoundary>
        <Stage />
      </WebGLBoundary>
      <div className="shade" />
      <Labels />
      <Header />
      <ChapterCard />
      <Nav />
    </>
  );
}
