/**
 * pass@k y pass^k a partir de n ensayos de una tarea, de los que c salieron bien.
 *
 * pass@k = 1 − C(n − c, k) / C(n, k)   (al menos uno de k intentos sale bien)
 * pass^k = C(c, k) / C(n, k)           (los k intentos salen bien)
 *
 * Los cocientes de combinaciones se calculan como productos de fracciones
 * menores que 1, así que nunca se pasa por números gigantes: n = 200 y k = 50
 * funcionan igual que n = 10.
 *
 * @param {number} n Ensayos de la tarea.
 * @param {number} c Ensayos que salieron bien.
 * @param {number} k Intentos que se consideran.
 * @returns {{ passAtK: number, passHatK: number }}
 */
function passK(n, c, k) {
  for (const [name, value] of [
    ['n', n],
    ['c', c],
    ['k', k],
  ]) {
    if (!Number.isInteger(value)) {
      throw new RangeError(`${name} debe ser un entero, y es ${value}.`)
    }
  }
  if (k < 1 || k > n) {
    throw new RangeError(`k debe estar entre 1 y n (${n}), y es ${k}.`)
  }
  if (c < 0 || c > n) {
    throw new RangeError(`c debe estar entre 0 y n (${n}), y es ${c}.`)
  }
  return { passAtK: passAtK(n, c, k), passHatK: passHatK(n, c, k) }
}

// C(n − c, k) / C(n, k) = ∏ (1 − k / i) para i de n − c + 1 a n  (Chen et al., 2021)
function passAtK(n, c, k) {
  if (n - c < k) {
    return 1
  }
  let allFail = 1
  for (let i = n - c + 1; i <= n; i += 1) {
    allFail *= 1 - k / i
  }
  return 1 - allFail
}

// C(c, k) / C(n, k) = ∏ (c − i) / (n − i) para i de 0 a k − 1
function passHatK(n, c, k) {
  if (c < k) {
    return 0
  }
  let allPass = 1
  for (let i = 0; i < k; i += 1) {
    allPass *= (c - i) / (n - i)
  }
  return allPass
}
