/* Jarbas · previsão do tempo (Open-Meteo: grátis, sem chave) */
"use strict";
(function (J) {
  const W = (J.clima = {});
  const COD = { 0: "céu limpo", 1: "quase sem nuvens", 2: "parcialmente nublado", 3: "nublado", 45: "neblina", 48: "neblina", 51: "garoa fraca", 53: "garoa", 55: "garoa forte", 61: "chuva fraca", 63: "chuva", 65: "chuva forte", 66: "chuva congelante", 67: "chuva congelante", 71: "neve fraca", 73: "neve", 75: "neve forte", 80: "pancadas de chuva fracas", 81: "pancadas de chuva", 82: "pancadas de chuva fortes", 95: "trovoadas", 96: "trovoadas com granizo", 99: "trovoadas com granizo" };
  /* onde: cidade dita, ou a localização do iPhone (pede permissão uma vez), ou a última usada */
  async function local(cidade) {
    if (cidade) {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cidade)}&count=1&language=pt&countryCode=BR`).then((x) => x.json());
      let g = (r.results || [])[0];
      if (!g) { const r2 = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cidade)}&count=1&language=pt`).then((x) => x.json()); g = (r2.results || [])[0]; }
      if (!g) throw new Error("cidade");
      return { lat: g.latitude, lon: g.longitude, nome: g.name };
    }
    try {
      const p = await new Promise((ok, falha) => navigator.geolocation.getCurrentPosition(ok, falha, { timeout: 8000, maximumAge: 30 * 60000 }));
      const l = { lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), nome: "" };
      J.store.set("clima.local", l); return l;
    } catch (e) {
      const salvo = J.store.get("clima.local", null); if (salvo) return salvo;
      throw new Error("local");
    }
  }
  W.previsao = async function (cidade, dia) {
    const l = await local(cidade);
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${l.lat}&longitude=${l.lon}&current=temperature_2m,weather_code,apparent_temperature&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FSao_Paulo&forecast_days=16`;
    const d = await fetch(u).then((x) => x.json());
    const hoje = J.agora().data; dia = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : hoje;
    const i = (d.daily.time || []).indexOf(dia);
    const onde = l.nome ? ` em ${l.nome}` : "";
    if (i < 0) return `Só tenho a previsão até 16 dias à frente, senhor.`;
    const max = Math.round(d.daily.temperature_2m_max[i]), min = Math.round(d.daily.temperature_2m_min[i]), chuva = d.daily.precipitation_probability_max[i], ceu = COD[d.daily.weather_code[i]] || "tempo variável";
    const quando = dia === hoje ? "Hoje" : dia === J.addDias(hoje, 1) ? "Amanhã" : J.rotuloDiaLongo(dia).replace(/^./, (x) => "N" + x.toLowerCase()).replace(/^N/, "Em ");
    let f = "";
    if (dia === hoje && d.current) f = `Agora faz ${Math.round(d.current.temperature_2m)} graus${onde}, ${COD[d.current.weather_code] || ceu}. `;
    f += `${quando}${dia === hoje ? "" : onde}: ${ceu}, mínima de ${min} e máxima de ${max} graus`;
    f += chuva != null ? (chuva >= 60 ? `, com ${chuva}% de chance de chuva. Leve o guarda-chuva, senhor.` : chuva >= 30 ? `, com ${chuva}% de chance de chuva.` : ", sem previsão de chuva.") : ".";
    return f;
  };
})(window.J);
