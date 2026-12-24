import { GameProvider, useAway, useGame } from './game'
import { AwayReportCard, CatchUpBar } from './ui/Away'
import { GameScreen } from './ui/GameScreen'
import { NewGame } from './ui/NewGame'
import { Online } from './ui/Online'
import { Start } from './ui/Start'

function Inner() {
  const { s, toast, conn, t, screen: which, goHome } = useGame()
  const { progress, report } = useAway()
  let screen
  // The game itself opens once the missed days are done: drawing it meanwhile only slows them down.
  if (s && progress?.first) screen = <div className="newgame" />
  else if (s) screen = <GameScreen />
  else if (conn !== 'off')
    screen = (
      <div className="newgame">
        <div className="card newgame-card">
          <h2>{t('mp.connecting')}</h2>
          <button onClick={goHome}>← {t('start.home')}</button>
        </div>
      </div>
    )
  else if (which === 'lobby') screen = <Online onBack={goHome} />
  else if (which === 'newSolo') screen = <NewGame onBack={goHome} />
  else screen = <Start />
  return (
    <>
      {screen}
      {progress && <CatchUpBar done={progress.done} total={progress.total} />}
      {s && !progress && report && <AwayReportCard />}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}

export default function App() {
  return (
    <GameProvider>
      <Inner />
    </GameProvider>
  )
}
