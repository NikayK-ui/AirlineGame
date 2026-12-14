import { GameProvider, useGame } from './game'
import { GameScreen } from './ui/GameScreen'
import { NewGame } from './ui/NewGame'
import { Online } from './ui/Online'

function Inner() {
  const { s, toast, conn, t, leaveWorld, lobby, openLobby, closeLobby } = useGame()
  let screen
  if (s) screen = <GameScreen />
  else if (conn !== 'off')
    screen = (
      <div className="newgame">
        <div className="card newgame-card">
          <h2>{t('mp.connecting')}</h2>
          <button onClick={leaveWorld}>← {t('mp.back')}</button>
        </div>
      </div>
    )
  else if (lobby) screen = <Online onBack={closeLobby} />
  else screen = <NewGame onOnline={openLobby} />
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
