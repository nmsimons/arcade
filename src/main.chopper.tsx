import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ChopperApp } from './ChopperApp'
import { configurePlatform } from './platform/runtime'
import { desktopPlatform } from './platform/desktop'
import './chopper.css'

configurePlatform(desktopPlatform(window.arcadeDesktop, 'chopper-valley'))

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><ChopperApp /></BrowserRouter></StrictMode>,
)
