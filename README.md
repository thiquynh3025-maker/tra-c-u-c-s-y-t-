# Tra cứu cơ sở y tế (Việt Nam)

Mở thư mục này bằng VS Code.

## Cách chạy
Cài tiện ích **Live Server** trong VS Code, chuột phải `index.html` > **Open with Live Server**.
(Có thể mở thẳng `index.html` bằng trình duyệt, nhưng chạy bằng Live Server sẽ ổn định hơn với tính năng định vị.)

## Cấu trúc
- `index.html`: giao diện
- `style.css`: màu sắc, bố cục
- `neighbors.js`: ranh giới Lào, Campuchia, Trung Quốc, Thái Lan, Myanmar... (Natural Earth, đã rút gọn, không cần mạng)
- `app.js`: tìm địa chỉ, tải cơ sở y tế, vẽ đường đi

## Nguồn dữ liệu (cần có mạng)
- Ranh giới 34 tỉnh/thành (gồm Hoàng Sa, Trường Sa): `Provinces.geojson` từ github.com/nguyenduy1133/Free-GIS-Data, vẽ vector nên nét luôn rõ khi zoom
- Nền đường phố: Esri World Street Map, chỉ hiện từ mức zoom gần (màu tỉnh mờ dần để lộ đường phố)
- Tìm địa chỉ: Nominatim
- Cơ sở y tế: Overpass API (OpenStreetMap)
- Chỉ đường: routing.openstreetmap.de (OSRM)

## Chỉnh sửa
- Màu và tên từng tuyến: biến `TIERS` đầu `app.js`
- Tốc độ ước tính từng phương tiện (kể cả tàu biển, dùng khi đi giữa đảo và đất liền): biến `MODES` (trường `v`, km/h)
- Cách suy ra tuyến từ tên cơ sở: hàm `classify`
- Màu, tên hiển thị và tỉnh "không sáp nhập" (màu cam): bảng `PROV` và `COL` trong `app.js`
