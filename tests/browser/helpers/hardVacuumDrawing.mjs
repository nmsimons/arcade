// Observe drawing commands before GPU batching and viewport culling. The scene
// registers its pen once in webgl/bridge.ts. Restore the native setter as soon
// as that pair arrives. No debug hooks or renderer switches in the game.
export async function observeFlightDrawing(page) {
  await page.addInitScript(()=>{
    const register=WeakMap.prototype.set
    WeakMap.prototype.set=function(key,value){
      const result=register.call(this,key,value)
      if (value?.pen===key && key?.fillText && value.canvas?.dataset?.vacuumScene) {
        WeakMap.prototype.set=register
        window.inspectFlightDrawing(Object.getPrototypeOf(key),Object.getPrototypeOf(value))
      }
      return result
    }
  })
}

export async function captureFloor(page) {
  await observeFlightDrawing(page)
  await page.addInitScript(()=>{
    window.floorWords=[]
    window.inspectFlightDrawing=pen=>{
      const original=pen.fillText
      pen.fillText=function(text,...args) {
        if(!window.floorWords.includes(text))window.floorWords.push(text)
        return original.call(this,text,...args)
      }
    }
  })
}
