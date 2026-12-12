const paths = {
  refresh: 'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
  settings: 'M4 7h3m4 0h9M4 17h9m4 0h3M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  search: 'M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0ZM15 15l5.5 5.5',
  attach: 'M9 13.5 16 6.5a2 2 0 0 1 3 3L10 18.5a4 4 0 0 1-6-6l9-9',
  copy: 'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM4 15H3V3h12v1',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  more: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
}

export default function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
