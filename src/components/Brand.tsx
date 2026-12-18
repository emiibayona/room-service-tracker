import { Building2 } from 'lucide-react'

export function Brand({ className = '' }: { className?: string }) {
  return <span className={'brand-lockup ' + className}>
    <span className="brand-mark" aria-hidden="true"><Building2 size={25} strokeWidth={1.35}/><i/></span>
    <span className="brand-wordmark"><strong>Torre Van Gogh</strong><small>Control de vidrios</small></span>
  </span>
}
