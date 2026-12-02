import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { Home } from './lab/Home'
import { MachineApp } from './lab/MachineApp'
import { LAB_BY_ID } from './lab/registry'
import { PROFILE_BY_ID } from './machines/registry'
import { WorkshopApp } from './workshop/WorkshopApp'

const id = location.hash.replace(/^#/, '')
// any hash change switches machine: modules resolve their profile once at load, so reload
window.addEventListener('hashchange', () => location.reload())

const root = id === 'workshop' ? <WorkshopApp /> : LAB_BY_ID[id] ? <MachineApp def={LAB_BY_ID[id]} /> : PROFILE_BY_ID[id] ? <App /> : <Home />

createRoot(document.getElementById('root')!).render(<StrictMode>{root}</StrictMode>)
