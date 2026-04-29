import tkinter as tk
from tkinter import messagebox
import random

class Minesweeper:
    def __init__(self, root):
        self.root = root
        self.root.title("Сапер")
        
        # Настройки игры
        self.rows = 10
        self.cols = 10
        self.mines_count = 15
        
        self.buttons = {}
        self.game_over = False
        self.flags = 0
        self.revealed_count = 0
        
        # Создание интерфейса
        self.create_widgets()
        self.start_new_game()

    def create_widgets(self):
        # Верхняя панель
        self.top_frame = tk.Frame(self.root)
        self.top_frame.pack(pady=5)
        
        self.restart_btn = tk.Button(self.top_frame, text="Новая игра", command=self.start_new_game)
        self.restart_btn.pack(side=tk.LEFT, padx=10)
        
        self.label_mines = tk.Label(self.top_frame, text=f"Мины: {self.mines_count}")
        self.label_mines.pack(side=tk.RIGHT, padx=10)

        # Игровое поле
        self.game_frame = tk.Frame(self.root)
        self.game_frame.pack(padx=10, pady=10)

    def start_new_game(self):
        self.game_over = False
        self.flags = 0
        self.revealed_count = 0
        self.label_mines.config(text=f"Мины: {self.mines_count}")
        
        # Очистка старого поля
        for widget in self.game_frame.winfo_children():
            widget.destroy()
        self.buttons = {}
        
        # Генерация сетки кнопок
        for r in range(self.rows):
            for c in range(self.cols):
                btn = tk.Button(
                    self.game_frame, 
                    width=2, 
                    height=1, 
                    font=('Arial', 12, 'bold'),
                    bg="#dddddd",
                    activebackground="#cccccc"
                )
                # Привязка событий: ЛКМ - открыть, ПКМ - флаг
                btn.bind('<Button-1>', lambda event, row=r, col=c: self.on_left_click(row, col))
                btn.bind('<Button-3>', lambda event, row=r, col=c: self.on_right_click(row, col))
                
                btn.grid(row=r, column=c)
                self.buttons[(r, c)] = {
                    'button': btn,
                    'is_mine': False,
                    'is_revealed': False,
                    'is_flagged': False,
                    'neighbor_mines': 0
                }

        self.place_mines()
        self.calculate_neighbors()

    def place_mines(self):
        mines_placed = 0
        while mines_placed < self.mines_count:
            r = random.randint(0, self.rows - 1)
            c = random.randint(0, self.cols - 1)
            if not self.buttons[(r, c)]['is_mine']:
                self.buttons[(r, c)]['is_mine'] = True
                mines_placed += 1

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

    def on_left_click(self, r, c):
        if self.game_over or self.buttons[(r, c)]['is_flagged'] or self.buttons[(r, c)]['is_revealed']:
            return

        cell = self.buttons[(r, c)]
        
        if cell['is_mine']:
            self.game_over_sequence(False)
        else:
            self.reveal_cell(r, c)
            if self.revealed_count == (self.rows * self.cols) - self.mines_count:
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
            
        self.label_mines.config(text=f"Мины: {self.mines_count - self.flags}")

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
            colors = {
                1: 'blue', 2: 'green', 3: 'red', 4: 'darkblue',
                5: 'brown', 6: 'teal', 7: 'black', 8: 'gray'
            }
            color = colors.get(cell['neighbor_mines'], 'black')
            btn.config(text=str(cell['neighbor_mines']), fg=color)
        else:
            # Если мин рядом нет, открываем соседей (рекурсия)
            for i in range(max(0, r-1), min(self.rows, r+2)):
                for j in range(max(0, c-1), min(self.cols, c+2)):
                    if (i, j) != (r, c):
                        self.reveal_cell(i, j)

    def game_over_sequence(self, won):
        self.game_over = True
        if won:
            messagebox.showinfo("Победа!", "Поздравляем! Вы разминировали все поле!")
        else:
            # Показать все мины
            for r in range(self.rows):
                for c in range(self.cols):
                    cell = self.buttons[(r, c)]
                    if cell['is_mine']:
                        cell['button'].config(text="💣", bg="red")
            messagebox.showerror("Взрыв!", "Вы подорвались на мине. Игра окончена.")

if __name__ == "__main__":
    root = tk.Tk()
    # Центрирование окна
    root.geometry("400x500")
    root.resizable(False, False)
    app = Minesweeper(root)
    root.mainloop()
