import { describe, it, expect, beforeEach } from 'vitest'
import { Container } from '../src/src/container'

describe('Container (DI)', () => {
  let container: Container

  beforeEach(() => {
    container = new Container()
  })

  describe('register + resolve', () => {
    it('should register and resolve singleton', () => {
      container.register('svc', () => ({ name: 'test' }))
      const a = container.resolve<{ name: string }>('svc')
      const b = container.resolve<{ name: string }>('svc')
      expect(a.name).toBe('test')
      expect(a).toBe(b) // 同一实例
    })

    it('should register and resolve transient', () => {
      container.registerTransient('svc', () => ({ id: Math.random() }))
      const a = container.resolve<{ id: number }>('svc')
      const b = container.resolve<{ id: number }>('svc')
      expect(a).not.toBe(b) // 不同实例
    })

    it('should register instance directly', () => {
      const instance = { value: 42 }
      container.registerInstance('cfg', instance)
      expect(container.resolve('cfg')).toBe(instance)
    })

    it('should resolve dependencies via container', () => {
      container.register('db', () => ({ query: () => 'result' }))
      container.register('svc', (c) => {
        const db = c.resolve<{ query: () => string }>('db')
        return { getData: () => db.query() }
      })
      const svc = container.resolve<{ getData: () => string }>('svc')
      expect(svc.getData()).toBe('result')
    })
  })

  describe('has', () => {
    it('should return true for registered tokens', () => {
      container.register('x', () => 1)
      expect(container.has('x')).toBe(true)
      expect(container.has('y')).toBe(false)
    })
  })

  describe('error handling', () => {
    it('should throw for unregistered token', () => {
      expect(() => container.resolve('missing')).toThrow('未注册的依赖')
    })

    it('should detect circular dependencies', () => {
      container.register('a', (c) => c.resolve('b'))
      container.register('b', (c) => c.resolve('a'))
      expect(() => container.resolve('a')).toThrow('循环依赖')
    })
  })

  describe('reset', () => {
    it('should clear all registrations', () => {
      container.register('x', () => 1)
      container.reset()
      expect(container.has('x')).toBe(false)
    })
  })
})
