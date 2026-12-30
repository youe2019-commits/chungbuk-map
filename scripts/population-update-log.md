# 인구 자동 갱신 기록

- 실행: 2026-12-30 17:11 (한국 시각)
- 결과: **갱신**
- 충북 인구밀도는 이미 2026년 11월 자료라 그대로 두고, 세종·경기 인구(nearby-areas.js)만 새로 썼습니다.
- 세종·경기 읍·면·동 인구: 2026년 11월 갱신 (세종 390,734명, 화성시 1,002,350명, 오산시 257,161명, 용인시 1,088,278명, 평택시 559,797명), 자료에 없는 1곳은 회색

    지금 데이터: 2026년 11월, 행정동 153곳
    맞는 주소: https://apis.data.go.kr/1741000/admmSexdAgePpltn/selectAdmmSexdAgePpltn
    응답(4300000000, lv 3, 202611) 앞부분: {"Response":{"head":{"pageNo":"1","resultCode":"3","totalCount":"0","numOfRows":"100","resultMsg":"NODATA_ERROR"},"items":""}}
    충북 전체 코드로는 자료가 없어 시·군·구 14곳별로 받습니다.
    응답(4313000000, lv 3, 202611) 앞부분: {"Response":{"head":{"pageNo":"1","resultCode":"0","totalCount":"25","numOfRows":"100","resultMsg":"NORMAL_SERVICE"},"items":{"item":[{"tong":"","male50AgeNmprCnt":"778","feml40AgeNmprCnt":"549","male80AgeNmprCnt":"174","male20AgeNmprCnt":"399","ban":"","totNmprCnt":"9691","feml0AgeNmprCnt":"362","male40AgeNmprCnt":"729","ctpvNm":"충청북도","male90AgeNmprCnt":"22","dongNm":"주덕읍","feml10AgeNmprCnt":"25
    찾은 항목 이름: {"code":"admmCd","total":"totNmprCnt","male":"maleNmprCnt","female":"femlNmprCnt"} / 전체 항목: tong, male50AgeNmprCnt, feml40AgeNmprCnt, male80AgeNmprCnt, male20AgeNmprCnt, ban, totNmprCnt, feml0AgeNmprCnt, male40AgeNmprCnt, ctpvNm, male90AgeNmprCnt, dongNm, feml10AgeNmprCnt, feml50AgeNmprCnt, male10AgeNmprCnt, feml100AgeNmprCnt, feml90AgeNmprCnt, male30AgeNmprCnt, feml20AgeNmprCnt, feml60AgeNmprCnt, femlNmprCnt, feml30AgeNmprCnt, male0AgeNmprCnt, feml80AgeNmprCnt, male100AgeNmprCnt, maleNmprCnt, sggNm, male60AgeNmprCnt, male70AgeNmprCnt, feml70AgeNmprCnt, admmCd, statsYm
    받은 자료: 2026년 11월, 153건
    서울: lv 1로 받음 (9,267,084명)
    인천: lv 1로 받음 (3,072,459명)
    경기: lv 1로 받음 (13,784,340명)
    세종·경기 자료에 없는 행정동 1곳: 고덕동 4122066000 / 자료에만 있는 코드: 4122067000 고덕1동, 4122068000 고덕2동
