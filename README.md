# 서울 119 상황지도

서울시 스마트서울뷰의 공개 119 출동 목록을 조회하는 **비공식 참고용 웹앱**입니다. 긴급 상황은 119에 직접 신고하세요. 접수·출동을 지시하거나 모든 사건을 실시간으로 보장하지 않습니다.

- 지도: WebGL 없이 동작하는 Leaflet, OpenStreetMap / 자치구 경계 전환. 공급자와 데이터 연결 상태를 각각 표시합니다.
- 목록: 발생순 / 최근 변경순, 유형·상태·자치구, 본문 검색, 종료 상태 숨김. 각 상세의 출처와 시간은 공개 자료 값입니다.
- 알림: 브라우저를 열고 있을 때 들어온 변경을 표시합니다. 최초 조회는 울리지 않으며, 효과음은 사용자가 켠 뒤에만 재생합니다.
- 저장: 기기에는 표시 환경설정만 저장합니다. 위치는 위치 버튼을 눌렀을 때 브라우저에서만 사용합니다. 서버나 저장소로 사건 데이터를 복제하지 않습니다.
- 배포: 기존 Pages 워크플로(저장소 main → Vite dist)를 유지합니다.

```sh
npm ci
npm test
npm run dev
npm run build
```


자치구 경계 자료: [seoul-maps](https://github.com/southkorea/seoul-maps), 통계청 2013·Lucy Park, [Apache-2.0](seoul-districts-LICENSE.txt). 도로 타일: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
