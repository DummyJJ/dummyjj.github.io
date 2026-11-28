// CSS matrix3d that maps the box (0,0)-(w,h) onto four corners [TL, TR, BR, BL] (px),
// i.e. a perspective homography: X = (a·x + b·y + c) / (g·x + h·y + 1), same for Y.
export function quadToMatrix3d(w, h, corners) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]];
  const A = [], B = [];
  src.forEach(([x, y], i) => {
    const [X, Y] = corners[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); B.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); B.push(Y);
  });
  const [a, b, c, d, e, f, g, hh] = solve(A, B);
  // column-major 4x4
  return `matrix3d(${[a, d, 0, g, b, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1].join(",")})`;
}

// Gaussian elimination with partial pivoting.
function solve(A, B) {
  const n = B.length, M = A.map((row, i) => [...row, B[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const k = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= k * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
