import {
  type ChangeEvent,
  type FocusEvent,
  memo,
  type MutableRefObject,
  type TextareaHTMLAttributes,
  useEffect,
  useRef,
  useState,
} from 'react';

interface BufferedTextareaProps extends Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange'
> {
  value: string;
  valueRef?: MutableRefObject<string>;
  onCommit: (nextValue: string) => void;
  commitDelayMs?: number;
}

export const BufferedTextarea = memo(function BufferedTextarea({
  value,
  valueRef,
  onCommit,
  commitDelayMs = 400,
  onBlur,
  ...rest
}: BufferedTextareaProps) {
  const [localValue, setLocalValue] = useState(value);
  const [trackedExternal, setTrackedExternal] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingValueRef = useRef<string | null>(null);
  const onCommitRef = useRef(onCommit);

  if (value !== trackedExternal) {
    setTrackedExternal(value);
    setLocalValue(value);
  }

  useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  useEffect(() => {
    // Tashqi qiymat (masalan, ovozli diktovka yoki ota-ariza nusxasi) yangilanganda
    // kutilayotgan eski debounce taymer uni ustidan yozib yubormasligi uchun bekor qilamiz
    if (pendingValueRef.current !== null && pendingValueRef.current !== value) {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      pendingValueRef.current = null;
    }
    if (valueRef) {
      valueRef.current = value;
    }
  }, [value, valueRef]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingValueRef.current !== null) {
        onCommitRef.current(pendingValueRef.current);
        pendingValueRef.current = null;
      }
    };
  }, []);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    setLocalValue(next);
    pendingValueRef.current = next;
    if (valueRef) {
      valueRef.current = next;
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      pendingValueRef.current = null;
      setTrackedExternal(next);
      onCommitRef.current(next);
    }, commitDelayMs);
  };

  const handleBlur = (e: FocusEvent<HTMLTextAreaElement>) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pendingValueRef.current !== null) {
      const next = pendingValueRef.current;
      pendingValueRef.current = null;
      setTrackedExternal(next);
      onCommitRef.current(next);
    }
    onBlur?.(e);
  };

  return <textarea {...rest} value={localValue} onChange={handleChange} onBlur={handleBlur} />;
});
