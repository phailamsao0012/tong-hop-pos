-- Hồ sơ nhân sự GIẢ cho bộ kiểm thử web đào tạo. Không có người thật. Mã NV bắt đầu bằng "T" để phân biệt.
-- Nạp vào CSDL thử của web tổng SAU khi đã chạy drizzle/*.sql.
DELETE FROM hr_assignments WHERE id LIKE 'tg_%';
DELETE FROM hr_employees WHERE id LIKE 'tg_%';
DELETE FROM hr_departments WHERE id LIKE 'tg_%';
DELETE FROM hr_titles WHERE id LIKE 'tg_%';
DELETE FROM hr_levels WHERE id LIKE 'tg_%';

INSERT INTO hr_departments (id,name,parent_id,kind,office_id,director_employee_id,active) VALUES
 ('tg_kd','Khối Kinh doanh',NULL,'block',NULL,NULL,1),
 ('tg_sale','Phòng Sale','tg_kd','department',NULL,NULL,1),
 ('tg_sale_t1','Team Bắc 1','tg_sale','team',NULL,NULL,1),
 ('tg_cskh','Phòng CSKH','tg_kd','department',NULL,NULL,1),
 ('tg_cskh_hn','Team Hà Nội','tg_cskh','team',NULL,NULL,1),
 ('tg_kt','Phòng Kế toán',NULL,'department',NULL,NULL,1),
 ('tg_mkt','Phòng Marketing',NULL,'department',NULL,NULL,1);

INSERT INTO hr_titles (id,name) VALUES
 ('tg_t_sale','Nhân viên Sale'),('tg_t_cskh','Nhân viên CSKH'),('tg_t_kt','Kế toán viên'),
 ('tg_t_nv','Nhân viên'),('tg_t_mkt','Nhân viên MKT'),('tg_t_cu','Chức danh không ai dùng');

INSERT INTO hr_levels (id,name,rank,is_manager) VALUES
 ('tg_lv_nv','Nhân viên',1,0),('tg_lv_ld','Leader',3,1),('tg_lv_mt','Mentor',2,0);

INSERT INTO hr_employees (id,code,full_name,email,phone,office_id,joined_on,status,left_on,main_user_id) VALUES
 ('tg_e01','TNV001','Nguyễn Văn An',NULL,NULL,NULL,'2026-01-05','chinh_thuc',NULL,NULL),
 ('tg_e02','TNV002','Trần Thị Bình',NULL,NULL,NULL,'2026-11-20','thu_viec',NULL,NULL),
 ('tg_e03','TNV003','Lê Văn Cường',NULL,NULL,NULL,'2025-06-01','da_nghi','2026-01-15',NULL),
 ('tg_e04','TNV004','Phạm Thị Dung',NULL,NULL,NULL,'2025-03-01','chinh_thuc',NULL,NULL),
 ('tg_e05','TNV005','Hoàng Văn Em',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e06','TNV006','Đỗ Thị Giang',NULL,NULL,NULL,'2025-02-01','chinh_thuc','2026-01-01',NULL),
 ('tg_e07','TNV007','Vũ Văn Hải',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e08','TNV008','Bùi Thị Lan',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e09','TNV009','Ngô Văn Minh',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e10','TNV010','Đặng Thị Ngọc',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e11','TNV011','Lý Văn Phúc',NULL,NULL,NULL,'2025-02-01','chinh_thuc','2099-12-31',NULL);

INSERT INTO hr_assignments (id,employee_id,department_id,level_id,title_id,manager_employee_id,is_primary,start_on,end_on) VALUES
 ('tg_a01','tg_e01','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2026-01-05',NULL),
 ('tg_a02','tg_e02','tg_cskh_hn','tg_lv_nv','tg_t_cskh',NULL,1,'2026-11-20',NULL),
 ('tg_a03','tg_e03','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-06-01','2026-01-15'),
 ('tg_a04','tg_e04','tg_kt','tg_lv_nv','tg_t_kt',NULL,1,'2025-03-01',NULL),
 ('tg_a05','tg_e05','tg_sale_t1','tg_lv_ld','tg_t_sale',NULL,1,'2025-02-01',NULL),
 ('tg_a06','tg_e06','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-02-01',NULL),
 ('tg_a07','tg_e07','tg_cskh','tg_lv_nv','tg_t_nv',NULL,1,'2025-02-01',NULL),
 ('tg_a08a','tg_e08','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-02-01','2026-01-01'),
 ('tg_a08b','tg_e08','tg_cskh_hn','tg_lv_mt','tg_t_cskh',NULL,1,'2026-01-02',NULL),
 ('tg_a09','tg_e09','tg_mkt','tg_lv_nv','tg_t_mkt',NULL,1,'2025-02-01',NULL),
 ('tg_a10','tg_e10',NULL,'tg_lv_nv','tg_t_cskh',NULL,1,'2025-02-01',NULL),
 ('tg_a11','tg_e11','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-02-01',NULL);
