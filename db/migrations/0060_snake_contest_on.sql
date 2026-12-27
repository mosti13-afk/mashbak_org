-- Turn the Snake contest on for the annual conference «الشبكة FULL بناسها» (Fri 15.1.27), as Mustafa asked on 27 Dec 2026
-- ("make it live"); the Admin > Events box «لعبة الأفعى لمن سجّل» shows the same flag and can switch it off again.
-- Matches nothing in databases without that event (local, test, staging).
update events set snake_game = true where id = 'fff8795b-c07e-4ba9-a6fe-ec2efee6c8be';
