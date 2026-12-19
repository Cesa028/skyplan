import { useState } from 'react'
import { CheckCircle2, CloudSun, Flag, MapPin, Plus, Trash2, Undo2 } from 'lucide-react'
import { PlaceSheet } from '../components/PlaceSheet'
import { Button, Card, EmptyState, IconButton, LargeTitle, Segmented } from '../components/ui'
import { useApp } from '../hooks/useApp'
import { todayYmd } from '../lib/time'
import type { Place, PlaceListKind } from '../lib/types'

const TEXT: Record<PlaceListKind, { empty: string; hint: string; add: string }> = {
  wish: {
    empty: 'Nessun luogo da visitare',
    hint: 'Aggiungi i posti dove vorresti volare: li ritrovi qui, con il meteo a un tocco.',
    add: 'Aggiungi un luogo da visitare',
  },
  visited: {
    empty: 'Nessun luogo visitato',
    hint: 'Quando hai volato in un posto della lista "Da visitare", segnalo come visitato. Puoi anche aggiungerlo direttamente qui.',
    add: 'Aggiungi un luogo visitato',
  },
}

/** Liste personali di luoghi: da visitare e già visitati. Si sincronizzano con Google Drive insieme ai luoghi. */
export function PlacesScreen({ navigate }: { navigate: (to: string) => void }) {
  const { places, upsertPlace, removePlace, selectPlace, currentPlace, toast } = useApp()
  const [tab, setTab] = useState<PlaceListKind>('wish')
  const [adding, setAdding] = useState(false)

  const byName = (a: Place, b: Place) => a.name.localeCompare(b.name, 'it')
  const wish = places.filter((p) => p.list === 'wish').sort(byName)
  const visited = places
    .filter((p) => p.list === 'visited')
    .sort((a, b) => (b.visitedOn ?? '').localeCompare(a.visitedOn ?? '') || byName(a, b))
  const shown = tab === 'wish' ? wish : visited

  const setList = async (p: Place, list: PlaceListKind | undefined) => {
    const next: Place = { ...p, list, visitedOn: list === 'visited' ? (p.visitedOn ?? todayYmd()) : undefined }
    // Un luogo che non è più in nessuna lista, né preferito né attivo, si può cancellare del tutto
    if (!list && !p.favorite && p.id !== currentPlace.id) await removePlace(p.id)
    else await upsertPlace(next)
  }

  const add = async (p: Place) => {
    if (p.list === tab) {
      toast(`${p.name} è già nella lista`, { tone: 'info' })
      return
    }
    await setList(p, tab)
    toast(tab === 'wish' ? `${p.name} aggiunto ai luoghi da visitare` : `${p.name} aggiunto ai luoghi visitati`)
  }

  const markVisited = async (p: Place) => {
    await upsertPlace({ ...p, list: 'visited', visitedOn: todayYmd() })
    toast(`${p.name} segnato come visitato`, { action: { label: 'Annulla', run: () => void upsertPlace(p) } })
  }

  const remove = async (p: Place) => {
    await setList(p, undefined)
    toast(`${p.name} tolto dalla lista`, { tone: 'info', action: { label: 'Annulla', run: () => void upsertPlace(p) } })
  }

  const openWeather = async (p: Place) => {
    await selectPlace(p)
    navigate('pianifica')
  }

  return (
    <div className="flex flex-col gap-4">
      <LargeTitle
        subtitle="I posti dove vuoi volare e quelli dove sei già stato"
        action={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Aggiungi</Button>}
      >
        Luoghi
      </LargeTitle>

      <div>
        <Segmented
          label="Lista"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'wish', label: `Da visitare (${wish.length})` },
            { value: 'visited', label: `Visitati (${visited.length})` },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={tab === 'wish' ? Flag : CheckCircle2}
          title={TEXT[tab].empty}
          action={<Button icon={Plus} onClick={() => setAdding(true)}>{TEXT[tab].add}</Button>}
        >
          {TEXT[tab].hint}
        </EmptyState>
      ) : (
        <Card className="!p-2">
          <ul className="flex flex-col">
            {shown.map((p) => (
              <li key={p.id} className="flex items-center gap-2 border-b border-line px-2 py-2 last:border-b-0">
                <button
                  type="button"
                  onClick={() => void openWeather(p)}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left transition duration-150 hover:bg-surface-2"
                  aria-label={`Apri il meteo di ${p.name}`}
                >
                  {tab === 'wish' ? <MapPin className="size-5 shrink-0 text-primary" aria-hidden /> : <CheckCircle2 className="size-5 shrink-0 text-ok" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {[tab === 'visited' && p.visitedOn ? `Visitato il ${p.visitedOn.split('-').reverse().join('/')}` : null, p.region].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
                <IconButton icon={CloudSun} label={`Meteo di ${p.name}`} onClick={() => void openWeather(p)} className="max-sm:hidden" />
                {tab === 'wish' ? (
                  <Button size="sm" icon={CheckCircle2} onClick={() => void markVisited(p)}>
                    Visitato
                  </Button>
                ) : (
                  <IconButton icon={Undo2} label={`Rimetti ${p.name} tra i luoghi da visitare`} onClick={() => void setList(p, 'wish')} />
                )}
                <IconButton icon={Trash2} label={`Togli ${p.name} dalla lista`} onClick={() => void remove(p)} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <PlaceSheet
        open={adding}
        onClose={() => setAdding(false)}
        title={TEXT[tab].add}
        intro="Cerca il luogo per nome o usa la tua posizione."
        onPick={add}
      />
    </div>
  )
}
