import tkinter as tk
from tkinter import messagebox, ttk
import random
import time

class Minesweeper:
    # Конфигурации уровней сложности
    DIFFICULTY_SETTINGS = {
        "Легкий": {"rows": 9, "cols": 9, "mines": 10},
        "Средний": {"rows": 16, "cols": 16, "mines": 40},
        "Сложный": {"rows": 16, "cols": 30, "mines": 99}
    }

    def __init__(self, root):
        self.root = root
        self.root.title("Сапер - Модернизированная версия")
        
        # Текущие настройки
        self.current_difficulty = "Средний"
        self.rows = self.DIFFICULTY_SETTINGS[self.current_difficulty]["rows"]
        self.cols = self.DIFFICULTY_SETTINGS[self.current_difficulty]["cols"]
        self.total_mines = self.DIFFICULTY_SETTINGS[self.current_difficulty]["mines"]
        
        self.buttons = {}
        self.game_over = False
        self.game_started = False  # Для логики "первый клик безопасен"
        self.flags = 0
        self.revealed_count = 0
        self.start_time = None
        self.timer_id = None
        
        # Цвета для цифр
        self.colors = {
            1: '#0000FF', 2: '#008000', 3: '#FF0000', 4: '#00008B',
            5: '#8B4513', 6: '#008B8B', 7: '#000000', 8: '#808080'
        }
        
        # Создание интерфейса
        self.create_widgets()
        self.start_new_game()

    def create_widgets(self):
        # Верхняя панель управления
        self.control_frame = tk.Frame(self.root, bg="#f0f0f0", pady=10)
        self.control_frame.pack(fill=tk.X)
        
        # Выбор сложности
        tk.Label(self.control_frame, text="Сложность:", bg="#f0f0f0").pack(side=tk.LEFT, padx=5)
        self.difficulty_var = tk.StringVar(value=self.current_difficulty)
        self.difficulty_combo = ttk.Combobox(
            self.control_frame, 
            textvariable=self.difficulty_var,
            values=list(self.DIFFICULTY_SETTINGS.keys()),
            state="readonly",
            width=10
        )
        self.difficulty_combo.pack(side=tk.LEFT, padx=5)
        self.difficulty_combo.bind('<<ComboboxSelected>>', self.on_difficulty_change)
        
        # Кнопка рестарта
        self.restart_btn = tk.Button(
            self.control_frame, 
            text="🔄 Новая игра", 
            command=self.start_new_game,
            font=("Arial", 10, "bold"),
            bg="#4CAF50",
            fg="white",
            relief=tk.RAISED,
            cursor="hand2"
        )
        self.restart_btn.pack(side=tk.LEFT, padx=20)
        
        # Статус бар (Мины и Таймер)
        self.status_frame = tk.Frame(self.control_frame, bg="#f0f0f0")
        self.status_frame.pack(side=tk.RIGHT, padx=10)
        
        self.label_mines = tk.Label(
            self.status_frame, 
            text=f"💣 {self.total_mines}", 
            font=("Arial", 12, "bold"),
            bg="#f0f0f0",
            fg="#d32f2f"
        )
        self.label_mines.pack(side=tk.LEFT, padx=10)
        
        self.label_timer = tk.Label(
            self.status_frame, 
            text="⏱ 000", 
            font=("Arial", 12, "bold"),
            bg="#f0f0f0",
            fg="#1976D2"
        )
        self.label_timer.pack(side=tk.LEFT, padx=10)

        # Рамка для игрового поля
        self.game_container = tk.Frame(self.root, bg="#bbbbbb", padx=5, pady=5)
        self.game_container.pack(expand=True, fill=tk.BOTH, padx=10, pady=10)
        
        self.game_frame = tk.Frame(self.game_container, bg="#bbbbbb")
        self.game_frame.pack()

    def on_difficulty_change(self, event):
        self.current_difficulty = self.difficulty_var.get()
        settings = self.DIFFICULTY_SETTINGS[self.current_difficulty]
        self.rows = settings["rows"]
        self.cols = settings["cols"]
        self.total_mines = settings["mines"]
        self.start_new_game()

    def start_new_game(self):
        self.game_over = False
        self.game_started = False
        self.flags = 0
        self.revealed_count = 0
        self.start_time = None
        
        # Сброс таймера
        if self.timer_id:
            self.root.after_cancel(self.timer_id)
            self.timer_id = None
        self.label_timer.config(text="⏱ 000")
        self.label_mines.config(text=f"💣 {self.total_mines}")
        
        # Очистка старого поля
        for widget in self.game_frame.winfo_children():
            widget.destroy()
        self.buttons = {}
        
        # Настройка размера окна под сложность
        cell_size = 30
        window_width = self.cols * cell_size + 40
        window_height = self.rows * cell_size + 150
        self.root.geometry(f"{window_width}x{window_height}")
        self.root.resizable(False, False)
        
        # Генерация сетки кнопок (пустой, мины будут размещены после первого клика)
        for r in range(self.rows):
            for c in range(self.cols):
                btn = tk.Button(
                    self.game_frame, 
                    width=2, 
                    height=1, 
                    font=('Arial', 14, 'bold'),
                    bg="#dddddd",
                    relief=tk.RAISED,
                    bd=2,
                    activebackground="#cccccc"
                )
                # ЛКМ - открыть
                btn.bind('<Button-1>', lambda event, row=r, col=c: self.on_left_click(row, col))
                # ПКМ - флаг
                btn.bind('<Button-3>', lambda event, row=r, col=c: self.on_right_click(row, col))
                # Двойной клик (или клик колесиком) - быстрое открытие
                btn.bind('<Double-Button-1>', lambda event, row=r, col=c: self.on_double_click(row, col))
                
                btn.grid(row=r, column=c, padx=1, pady=1)
                self.buttons[(r, c)] = {
                    'button': btn,
                    'is_mine': False,
                    'is_revealed': False,
                    'is_flagged': False,
                    'neighbor_mines': 0
                }

    def place_mines(self, safe_r, safe_c):
        """Размещает мины, исключая клетку первого клика и её соседей"""
        mines_placed = 0
        # Определяем безопасную зону вокруг первого клика
        safe_zone = set()
        for i in range(max(0, safe_r-1), min(self.rows, safe_r+2)):
            for j in range(max(0, safe_c-1), min(self.cols, safe_c+2)):
                safe_zone.add((i, j))
        
        while mines_placed < self.total_mines:
            r = random.randint(0, self.rows - 1)
            c = random.randint(0, self.cols - 1)
            if (r, c) not in safe_zone and not self.buttons[(r, c)]['is_mine']:
                self.buttons[(r, c)]['is_mine'] = True
                mines_placed += 1
        
        self.calculate_neighbors()

    def calculate_neighbors(self):
        for r in range(self.rows):
            for c in range(self.cols):
                if self.buttons[(r, c)]['is_mine']:
                    continue
                
                count = 0
                for i in range(max(0, r-1), min(self.rows, r+2)):
                    for j in range(max(0, c-1), min(self.cols, c+2)):
                        if (i, j) != (r, c) and self.buttons[(i, j)]['is_mine']:
                            count += 1
                self.buttons[(r, c)]['neighbor_mines'] = count

    def start_timer(self):
        self.start_time = time.time()
        self.update_timer()

    def update_timer(self):
        if not self.game_over and self.game_started:
            elapsed = int(time.time() - self.start_time)
            self.label_timer.config(text=f"⏱ {elapsed:03d}")
            self.timer_id = self.root.after(1000, self.update_timer)

    def on_left_click(self, r, c):
        if self.game_over or self.buttons[(r, c)]['is_flagged'] or self.buttons[(r, c)]['is_revealed']:
            return

        # Первый клик - генерируем мины и запускаем таймер
        if not self.game_started:
            self.game_started = True
            self.place_mines(r, c)
            self.start_timer()

        cell = self.buttons[(r, c)]
        
        if cell['is_mine']:
            self.game_over_sequence(False)
        else:
            self.reveal_cell(r, c)
            if self.revealed_count == (self.rows * self.cols) - self.total_mines:
                self.game_over_sequence(True)

    def on_right_click(self, r, c):
        if self.game_over or self.buttons[(r, c)]['is_revealed']:
            return

        cell = self.buttons[(r, c)]
        btn = cell['button']
        
        if cell['is_flagged']:
            cell['is_flagged'] = False
            btn.config(text="", bg="#dddddd")
            self.flags -= 1
        else:
            cell['is_flagged'] = True
            btn.config(text="🚩", fg="red")
            self.flags += 1
            
        self.label_mines.config(text=f"💣 {self.total_mines - self.flags}")

    def on_double_click(self, r, c):
        """Быстрое открытие соседей, если расставлены все флажки вокруг цифры"""
        if self.game_over or not self.buttons[(r, c)]['is_revealed']:
            return
            
        cell = self.buttons[(r, c)]
        neighbor_mines = cell['neighbor_mines']
        
        if neighbor_mines == 0:
            return

        # Подсчет флажков вокруг
        flags_around = 0
        neighbors = []
        for i in range(max(0, r-1), min(self.rows, r+2)):
            for j in range(max(0, c-1), min(self.cols, c+2)):
                if (i, j) != (r, c):
                    neighbors.append((i, j))
                    if self.buttons[(i, j)]['is_flagged']:
                        flags_around += 1
        
        # Если флажков столько же, сколько мин вокруг, открываем остальные
        if flags_around == neighbor_mines:
            for nr, nc in neighbors:
                if not self.buttons[(nr, nc)]['is_flagged'] and not self.buttons[(nr, nc)]['is_revealed']:
                    self.on_left_click(nr, nc)

    def reveal_cell(self, r, c):
        if (r < 0 or r >= self.rows or c < 0 or c >= self.cols or 
            self.buttons[(r, c)]['is_revealed'] or self.buttons[(r, c)]['is_flagged']):
            return

        cell = self.buttons[(r, c)]
        cell['is_revealed'] = True
        self.revealed_count += 1
        
        btn = cell['button']
        btn.config(relief=tk.SUNKEN, bg="#eeeeee")

        if cell['neighbor_mines'] > 0:
            color = self.colors.get(cell['neighbor_mines'], 'black')
            btn.config(text=str(cell['neighbor_mines']), fg=color)
        else:
            # Если мин рядом нет, открываем соседей (рекурсия)
            for i in range(max(0, r-1), min(self.rows, r+2)):
                for j in range(max(0, c-1), min(self.cols, c+2)):
                    if (i, j) != (r, c):
                        self.reveal_cell(i, j)

    def game_over_sequence(self, won):
        self.game_over = True
        if self.timer_id:
            self.root.after_cancel(self.timer_id)
            
        if won:
            final_time = self.label_timer.cget("text").split()[1]
            messagebox.showinfo("Победа!", f"Поздравляем!\nВы разминировали поле за {final_time} сек.")
        else:
            # Показать все мины
            for r in range(self.rows):
                for c in range(self.cols):
                    cell = self.buttons[(r, c)]
                    if cell['is_mine'] and not cell['is_flagged']:
                        cell['button'].config(text="💣", bg="#ffcccc")
                    elif cell['is_flagged'] and not cell['is_mine']:
                        # Неверный флаг
                        cell['button'].config(text="❌", bg="#ffcccc")
            messagebox.showerror("Взрыв!", "Вы подорвались на мине. Игра окончена.")

if __name__ == "__main__":
    root = tk.Tk()
    # Применение темы
    style = ttk.Style()
    style.theme_use('clam')
    
    app = Minesweeper(root)
    root.mainloop()
