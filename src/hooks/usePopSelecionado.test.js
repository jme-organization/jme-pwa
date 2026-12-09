import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePopSelecionado, CHAVE_POP } from './usePopSelecionado';

describe('usePopSelecionado', () => {
  beforeEach(() => localStorage.clear());

  it('começa em Todos', () => {
    const { result } = renderHook(() => usePopSelecionado());
    expect(result.current[0]).toBe('Todos');
  });

  it('lembra a escolha', () => {
    const { result, unmount } = renderHook(() => usePopSelecionado());
    act(() => result.current[1]('OURO'));
    expect(result.current[0]).toBe('OURO');
    expect(localStorage.getItem(CHAVE_POP)).toBe('OURO');
    unmount();
    expect(renderHook(() => usePopSelecionado()).result.current[0]).toBe('OURO');
  });

  it('valor inválido guardado volta para Todos', () => {
    localStorage.setItem(CHAVE_POP, 'lixo');
    expect(renderHook(() => usePopSelecionado()).result.current[0]).toBe('Todos');
    const { result } = renderHook(() => usePopSelecionado());
    act(() => result.current[1]('nada'));
    expect(result.current[0]).toBe('Todos');
  });
});
