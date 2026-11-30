import {it,expect,vi,afterEach} from 'vitest';
import {watchForegroundUpdates} from '../src/domain/foregroundUpdates';
afterEach(()=>vi.useRealTimers());
it('checks once on return, skips background events, retries online, and cleans up',async()=>{
 vi.useFakeTimers();
 const page=Object.assign(new EventTarget(),{visibilityState:'hidden'});
 const browser=new EventTarget();const check=vi.fn(async()=>{});
 const stop=watchForegroundUpdates(check,page as Document,browser as Window);
 browser.dispatchEvent(new Event('online'));await vi.advanceTimersByTimeAsync(300);expect(check).not.toHaveBeenCalled();
 page.visibilityState='visible';page.dispatchEvent(new Event('visibilitychange'));browser.dispatchEvent(new Event('focus'));browser.dispatchEvent(new Event('pageshow'));
 await vi.advanceTimersByTimeAsync(300);expect(check).toHaveBeenCalledTimes(1);
 browser.dispatchEvent(new Event('online'));await vi.advanceTimersByTimeAsync(300);expect(check).toHaveBeenCalledTimes(2);
 browser.dispatchEvent(new Event('focus'));page.visibilityState='hidden';page.dispatchEvent(new Event('visibilitychange'));await vi.advanceTimersByTimeAsync(300);expect(check).toHaveBeenCalledTimes(2);
 page.visibilityState='visible';browser.dispatchEvent(new Event('pageshow'));stop();browser.dispatchEvent(new Event('focus'));await vi.advanceTimersByTimeAsync(300);expect(check).toHaveBeenCalledTimes(2);
});
