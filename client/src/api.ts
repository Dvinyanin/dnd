export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number };

export async function request<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

const commonErrors: Record<number, string> = {
  0: 'Нет связи с сервером. Попробуйте ещё раз.',
  429: 'Слишком много попыток. Попробуйте через несколько минут.',
};

export const getErrorText = (
  status: number,
  texts: Partial<Record<number, string>> = {},
) =>
  texts[status] ?? commonErrors[status] ?? 'Не получилось. Попробуйте ещё раз.';
