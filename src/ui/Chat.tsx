import { useEffect, useRef, useState } from 'react'
import { useRunningGame } from '../game'

/** Chat with the other players of the online world. */
export function Chat() {
  const { chat, unread, sendChat, markRead, t, lang } = useRunningGame()
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
    // Only read when you can actually see it: not while the page is in the background.
    const seen = () => {
      if (document.visibilityState === 'visible') markRead()
    }
    seen()
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.at(-1)?.id, unread])
  const time = (at: number) => new Date(at).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
  return (
    <div className="chat">
      <div className="chat-log">
        {chat.length === 0 && <p className="muted">{t('chat.empty')}</p>}
        {chat.map((m) => (
          <div key={m.id} className="chat-line">
            <div className="small">
              <b>{m.airline}</b> <span className="muted">({m.user}) · {time(m.at)}</span>
            </div>
            <div className="chat-text">{m.text}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          sendChat(text)
          setText('')
        }}
      >
        <input className="grow" value={text} maxLength={500} placeholder={t('chat.placeholder')} onChange={(e) => setText(e.target.value)} />
        <button className="primary" type="submit" disabled={!text.trim()}>{t('chat.send')}</button>
      </form>
    </div>
  )
}
