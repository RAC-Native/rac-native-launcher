// One option of a settings page: its name, and its value changed with left / right (or a click: the next one).
export function OptionRow({
  label,
  values,
  index,
  onChange,
  onFocus,
  autofocus
}: {
  label: string
  values: string[]
  index: number
  onChange: (i: number) => void
  onFocus?: () => void
  autofocus?: boolean
}): React.JSX.Element {
  return (
    <button
      role="listitem"
      className="setting"
      data-nav
      data-nav-lr
      data-sound="tick"
      data-autofocus={autofocus ? '' : undefined}
      onFocus={onFocus}
      onClick={() => onChange(index === values.length - 1 ? 0 : index + 1)}
    >
      <span className="n">{label}</span>
      <span className="v">
        <span
          className="arr"
          onClick={(e) => {
            e.stopPropagation()
            onChange(index === 0 ? values.length - 1 : index - 1)
          }}
        >
          &#8249;
        </span>
        <span className="val">{values[index]}</span>
        <span className="arr">&#8250;</span>
      </span>
    </button>
  )
}

/** A row that does something when pressed (open a folder, a dialog). */
export function ActionRow({ label, value, onPress, onFocus, disabled, autofocus, mono }: { label: string; value?: string; onPress: () => void; onFocus?: () => void; disabled?: boolean; autofocus?: boolean; mono?: boolean }): React.JSX.Element {
  return (
    <button className="setting" data-nav data-autofocus={autofocus ? '' : undefined} onFocus={onFocus} onClick={onPress} disabled={disabled}>
      <span className="n">{label}</span>
      {value !== undefined && (
        <span className={'v faint' + (mono ? ' mono' : '')} style={mono ? { fontSize: 12 } : undefined}>
          {value}
        </span>
      )}
    </button>
  )
}
