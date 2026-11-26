import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import './globals.css';
export const metadata:Metadata={title:'FORGE · Training journal',description:'Your personal workout schedule, set log and daily habits.',manifest:'/manifest.webmanifest',icons:{icon:'/icon-192.png',apple:'/icon-192.png'}};
export const viewport:Viewport={themeColor:'#101110',width:'device-width',initialScale:1,viewportFit:'cover'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en" className={GeistSans.className}><body>{children}</body></html>}
