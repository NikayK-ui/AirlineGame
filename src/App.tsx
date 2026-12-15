import { GameProvider, useGame } from './game'
import { GameScreen } from './ui/GameScreen'
import { NewGame } from './ui/NewGame'
import { Online } from './ui/Online'
import { Start } from './ui/Start'

function Inner() {
  const { s, toast, conn, t, screen: which, goHome } = useGame()
  let screen
  if (s) screen = <GameScreen />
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
