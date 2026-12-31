import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/huninn'
import './index.css'
import "./lib/theme.js";
import { endIntro } from "./lib/intro.js";
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
endIntro();
