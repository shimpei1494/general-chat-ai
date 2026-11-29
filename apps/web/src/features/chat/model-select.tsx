type Props = {
  models: string[];
  value: string | null;
  onChange: (model: string) => void;
  disabled?: boolean;
};

/** 利用可能モデルから選ぶ。会話の途中でも切り替えられる。 */
export function ModelSelect({ models, value, onChange, disabled }: Props) {
  if (models.length === 0) return <span className="model-label">モデル未設定</span>;
  return (
    <label className="model-select">
      <span className="sr-only">モデル</span>
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        {models.map((model) => (
          <option key={model} value={model}>
            {model}
          </option>
        ))}
      </select>
    </label>
  );
}
