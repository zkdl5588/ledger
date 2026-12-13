export async function onRequest(context) {
  const { request, env } = context;
  const db = env.DB;

  if (!db) {
    return jsonResponse({ error: "D1 바인딩(DB)이 설정되지 않았습니다." }, 500);
  }

  try {
    // 1. 전체 내역 조회
    if (request.method === "GET") {
      const { results } = await db
        .prepare("SELECT id, date, type, category, amount, memo FROM records ORDER BY date ASC, id ASC")
        .all();
      return jsonResponse({ records: results || [] });
    }

    // 2. 새 내역 추가 또는 CSV 일괄 덮어쓰기
    if (request.method === "POST") {
      const body = await request.json();

      // CSV 파일 업로드 시 전체 교체
      if (body.action === "replaceAll" && Array.isArray(body.records)) {
        const stmts = [db.prepare("DELETE FROM records")];
        const insertStmt = db.prepare(
          "INSERT INTO records (date, type, category, amount, memo) VALUES (?, ?, ?, ?, ?)"
        );
        for (const r of body.records) {
          stmts.push(insertStmt.bind(r.date, r.type, r.category, r.amount, r.memo || ""));
        }
        await db.batch(stmts);
        return jsonResponse({ ok: true });
      }

      // 단건 추가
      const { date, type, category, amount, memo } = body;
      const result = await db
        .prepare("INSERT INTO records (date, type, category, amount, memo) VALUES (?, ?, ?, ?, ?)")
        .bind(date, type, category, amount, memo || "")
        .run();

      return jsonResponse({ ok: true, id: result.meta?.last_row_id });
    }

    // 3. 기존 내역 수정
    if (request.method === "PUT") {
      const { id, date, type, category, amount, memo } = await request.json();
      await db
        .prepare("UPDATE records SET date = ?, type = ?, category = ?, amount = ?, memo = ? WHERE id = ?")
        .bind(date, type, category, amount, memo || "", id)
        .run();
      return jsonResponse({ ok: true });
    }

    // 4. 선택 내역 삭제
    if (request.method === "DELETE") {
      const url = new URL(request.url);
      const id = Number(url.searchParams.get("id"));
      await db.prepare("DELETE FROM records WHERE id = ?").bind(id).run();
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "허용되지 않은 메서드입니다." }, 405);
  } catch (err) {
    return jsonResponse({ error: err.message || "서버 오류" }, 500);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}