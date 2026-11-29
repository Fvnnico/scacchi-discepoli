import { render } from 'preact';
import 'chessground/assets/chessground.base.css';
import { App } from './app.tsx';
import './style.css';

render(<App />, document.getElementById('app')!);
