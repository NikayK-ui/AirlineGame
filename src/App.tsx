import { GameProvider, useGame } from './game'
import { GameScreen } from './ui/GameScreen'
import { NewGame } from './ui/NewGame'

function Inner() {
  const { s, toast } = useGame()
  return (
    <>
      {s ? <GameScreen /> : <NewGame />}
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
